/**
 * ALVENIMA — клиентская активация лицензии.
 *
 * Подключается в index.html ПЕРЕД app.js.
 * Сервер: https://api.alvenima.ru (Cloudflare Worker + D1).
 *
 * Логика:
 *   - нет токена                -> экран активации;
 *   - токен действует           -> приложение открывается без сети;
 *   - токен истёк               -> POST /check; нет сети -> 7 дней grace;
 *   - сервер отозвал лицензию   -> экран активации.
 *
 * В localStorage лежит только выданный токен и срок. Ключ не хранится.
 */
(function () {
  'use strict';

  var API_BASE = 'https://api.alvenima.ru';
  var STORAGE_KEY = 'alvenima_license_v1';
  var INSTALL_KEY = 'alvenima_install_id';
  var LICENSE_KEYS = [STORAGE_KEY, INSTALL_KEY];
  var GRACE_MS = 7 * 24 * 60 * 60 * 1000;
  var CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
  var TIMEOUT_MS = 15000;

  var current = {};
  var memoryState = null;
  var storageOk = true;
  var gate = null;
  var gateMode = 'first';
  var gateBusy = false;
  var toastTimer = null;

  /**
   * Служебные ключи лицензии. Их нельзя включать в ручной/облачный бэкап
   * и нельзя удалять при восстановлении или очистке данных приложения.
   */
  function isLicenseKey(key) {
    return LICENSE_KEYS.indexOf(String(key)) !== -1;
  }
  window.isAlvenimaLicenseKey = isLicenseKey;

  /* ------------------------------------------------------------------ */
  /* Состояние                                                           */
  /* ------------------------------------------------------------------ */

  function probeStorage() {
    try {
      localStorage.setItem('__alv_probe__', '1');
      localStorage.removeItem('__alv_probe__');
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return memoryState || {};
    }
  }

  function saveState(patch) {
    current = Object.assign({}, current, patch);
    memoryState = current;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (e) {
      storageOk = false;
    }
    return current;
  }

  function clearToken() {
    saveState({ token: null, expiresAt: 0, lastCheckAt: 0 });
  }

  function uuid() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (e) {}

    var bytes = new Uint8Array(16);
    try {
      window.crypto.getRandomValues(bytes);
    } catch (e) {
      for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = Array.prototype.map.call(bytes, function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) +
      '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  function ensureInstallId() {
    var id = current.installId;

    if (!id) {
      try { id = localStorage.getItem(INSTALL_KEY); } catch (e) {}
    }
    if (!id || !/^[A-Za-z0-9._:-]{8,128}$/.test(id)) {
      id = uuid();
    }

    current.installId = id;
    saveState({ installId: id });
    try { localStorage.setItem(INSTALL_KEY, id); } catch (e) {}
    return id;
  }

  /* ------------------------------------------------------------------ */
  /* Сеть                                                                */
  /* ------------------------------------------------------------------ */

  function toMs(value) {
    var n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n < 1000000000000 ? n * 1000 : n;
  }

  function post(path, payload) {
    return new Promise(function (resolve) {
      var controller = null;
      try {
        if (typeof AbortController !== 'undefined') controller = new AbortController();
      } catch (e) {}

      var timer = setTimeout(function () {
        if (controller) controller.abort();
      }, TIMEOUT_MS);

      var options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {}),
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors'
      };
      if (controller) options.signal = controller.signal;

      fetch(API_BASE + path, options)
        .then(function (res) {
          return res.text().then(function (text) {
            var data = null;
            try { data = JSON.parse(text); } catch (e) {}
            clearTimeout(timer);
            resolve({
              ok: !!res.ok,
              status: res.status,
              data: data,
              network: false
            });
          });
        })
        .catch(function () {
          clearTimeout(timer);
          resolve({ ok: false, status: 0, data: null, network: true });
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Форматирование ключа                                                */
  /* ------------------------------------------------------------------ */

  function formatKeyInput(value) {
    var s = String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (s.indexOf('ALV') === 0) s = s.slice(3);
    s = s.slice(0, 20);
    if (!s) return '';

    var groups = [];
    for (var i = 0; i < s.length; i += 5) groups.push(s.slice(i, i + 5));
    return 'ALV-' + groups.join('-');
  }

  function keyBody(value) {
    var s = String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (s.indexOf('ALV') === 0) s = s.slice(3);
    return s;
  }

  /* ------------------------------------------------------------------ */
  /* Статус                                                              */
  /* ------------------------------------------------------------------ */

  function formatDate(ms) {
    try {
      return new Date(ms).toLocaleDateString('ru-RU', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      });
    } catch (e) {
      return '—';
    }
  }

  function graceDaysLeft(state, now) {
    var until = Number(state.expiresAt || 0) + GRACE_MS;
    var left = until - now;
    if (left <= 0) return 0;
    return Math.ceil(left / 86400000);
  }

  function statusInfo(state, now) {
    now = now || Date.now();
    var expiresAt = Number(state.expiresAt || 0);

    if (state.trial) {
      if (now < expiresAt) {
        var trialDays = Math.ceil((expiresAt - now) / 86400000);
        return {
          key: 'trial',
          text: 'Пробный период · осталось ' + trialDays + ' дн.',
          color: '#facc15',
          canRun: true,
          expiresAt: expiresAt,
          trial: true
        };
      }
      return {
        key: 'trial_expired',
        text: 'Пробный период закончился',
        color: '#ff6b6b',
        canRun: false,
        expiresAt: expiresAt,
        trial: true
      };
    }

    if (!state.token) {
      return {
        key: 'none',
        text: 'Не активирована',
        color: '#ff6b6b',
        canRun: false,
        expiresAt: 0
      };
    }

    if (now < expiresAt) {
      return {
        key: 'active',
        text: 'Активна до ' + formatDate(expiresAt),
        color: '#4ade80',
        canRun: true,
        expiresAt: expiresAt
      };
    }

    var days = graceDaysLeft(state, now);
    if (days > 0) {
      return {
        key: 'grace',
        text: 'Офлайн-режим · осталось ' + days + ' дн.',
        color: '#facc15',
        canRun: true,
        expiresAt: expiresAt,
        graceDays: days
      };
    }

    return {
      key: 'expired',
      text: 'Срок действия истёк',
      color: '#ff6b6b',
      canRun: false,
      expiresAt: expiresAt
    };
  }

  function hasUsableLicense() {
    return statusInfo(current, Date.now()).canRun;
  }

  // Только debug-сборка: не требуем ключ при тестировании.
  function isDebugBuild() {
    try {
      return !!(window.AndroidApp &&
        typeof window.AndroidApp.isDebugBuild === 'function' &&
        window.AndroidApp.isDebugBuild());
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Стили                                                               */
  /* ------------------------------------------------------------------ */

  function injectStyles() {
    if (document.getElementById('alv-license-style')) return;

    var style = document.createElement('style');
    style.id = 'alv-license-style';
    style.textContent = [
      '#alv-license-gate{position:fixed;inset:0;z-index:2147483000;display:none;',
      'align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;',
      'background:radial-gradient(circle at 50% 0%,#0b2029 0%,#050708 58%,#030405 100%);',
      'overflow:auto;-webkit-overflow-scrolling:touch;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;}',
      '#alv-license-gate.alv-show{display:flex;}',
      '.alv-gate-card{width:100%;max-width:430px;background:#0d1113;border:1px solid #1d2a30;',
      'border-radius:18px;padding:26px 22px 22px;box-sizing:border-box;',
      'box-shadow:0 24px 70px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.03);}',
      '.alv-gate-brand{font-size:13px;letter-spacing:.28em;color:#00c2ff;font-weight:700;',
      'text-align:center;margin-bottom:6px;}',
      '.alv-gate-brand span{color:#5d7078;font-weight:600;}',
      '.alv-gate-title{margin:0 0 8px;color:#f2f8fa;font-size:24px;line-height:1.2;text-align:center;font-weight:700;}',
      '.alv-gate-text{margin:0 0 18px;color:#8a9aa2;font-size:13px;line-height:1.5;text-align:center;}',
      '.alv-key-label{display:block;color:#67777f;font-size:11px;letter-spacing:.12em;',
      'text-transform:uppercase;margin:0 0 8px 2px;}',
      '.alv-key-input{width:100%;box-sizing:border-box;background:#070a0b;border:1px solid #26363d;',
      'border-radius:12px;color:#f2f8fa;font-size:18px;letter-spacing:.06em;padding:15px 14px;',
      'outline:none;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;',
      'text-transform:uppercase;transition:border-color .15s,box-shadow .15s;}',
      '.alv-key-input:focus{border-color:#00c2ff;box-shadow:0 0 0 3px rgba(0,194,255,.14);}',
      '.alv-key-input::placeholder{color:#3d4b51;letter-spacing:.04em;}',
      '.alv-btn{display:block;width:100%;box-sizing:border-box;border-radius:12px;padding:14px 16px;',
      'font-size:15px;font-weight:700;cursor:pointer;border:1px solid transparent;margin-top:12px;',
      'font-family:inherit;transition:opacity .15s,transform .05s;}',
      '.alv-btn:active{transform:scale(.995);}',
      '.alv-btn-primary{background:#00c2ff;color:#00161d;border-color:#00c2ff;}',
      '.alv-btn-primary:disabled{opacity:.55;cursor:default;}',
      '.alv-btn-ghost{background:transparent;color:#8a9aa2;border-color:#243238;}',
      '.alv-status{min-height:20px;margin-top:14px;font-size:13px;line-height:1.45;text-align:center;}',
      '.alv-status.error{color:#ff6b6b;}',
      '.alv-status.ok{color:#4ade80;}',
      '.alv-status.info{color:#8a9aa2;}',
      '.alv-note{margin-top:16px;padding-top:14px;border-top:1px solid #182226;color:#5d6d74;',
      'font-size:11px;line-height:1.5;text-align:center;}',
      '#alv-grace-banner{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));',
      'z-index:2147482000;display:none;align-items:center;gap:10px;justify-content:space-between;',
      'background:#241d0b;border:1px solid #6b5410;border-radius:12px;padding:10px 12px;',
      'box-shadow:0 10px 30px rgba(0,0,0,.45);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;}',
      '#alv-grace-banner.alv-show{display:flex;}',
      '#alv-grace-text{color:#ffd76a;font-size:12px;line-height:1.35;}',
      '#alv-grace-check{flex:0 0 auto;background:transparent;border:1px solid #8a6d16;color:#ffd76a;',
      'border-radius:8px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;}',
      '#alv-license-card .alv-card-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;}',
      '#alv-license-card .alv-card-label{font-size:12px;color:#777;letter-spacing:.08em;margin-bottom:5px;}',
      '#alv-license-card .alv-card-status{font-size:14px;font-weight:700;line-height:1.35;}',
      '#alv-license-card .alv-card-hint{font-size:11px;color:#5d6d74;margin-top:4px;',
      'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}',
      '#alv-license-card .alv-card-btn{flex:0 0 auto;background:#12232a;border:1px solid #1f4653;',
      'color:#00c2ff;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;}',
      '.alv-toast{position:fixed;left:50%;bottom:calc(86px + env(safe-area-inset-bottom,0px));',
      'transform:translateX(-50%);z-index:2147482500;background:#102027;border:1px solid #1f4653;',
      'color:#dff6ff;padding:11px 16px;border-radius:10px;font-size:13px;max-width:90vw;',
      'box-sizing:border-box;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.5);',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;}',
      'body.alv-gate-open{overflow:hidden !important;}'
    ].join('');
    document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------ */
  /* Экран активации                                                     */
  /* ------------------------------------------------------------------ */

  function buildGate() {
    if (gate) return gate;

    gate = document.createElement('div');
    gate.id = 'alv-license-gate';
    gate.innerHTML = [
      '<div class="alv-gate-card">',
      '  <div class="alv-gate-brand">ALVENIMA <span>ERP</span></div>',
      '  <h1 class="alv-gate-title" id="alv-gate-title">Активация</h1>',
      '  <p class="alv-gate-text" id="alv-gate-text">Введите ключ активации. Ключ выдаётся один раз и привязывается к устройству.</p>',
      '  <label class="alv-key-label" for="alv-key-input">Ключ активации</label>',
      '  <input id="alv-key-input" class="alv-key-input" type="text"',
      '         placeholder="ALV-XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off"',
      '         autocapitalize="characters" autocorrect="off" spellcheck="false"',
      '         inputmode="text" maxlength="29">',
      '  <button id="alv-activate-btn" class="alv-btn alv-btn-primary" type="button">Активировать</button>',
      '  <button id="alv-trial-btn" class="alv-btn alv-btn-ghost" type="button" style="margin-top:8px;">Попробовать 7 дней бесплатно</button>',
      '  <button id="alv-cancel-btn" class="alv-btn alv-btn-ghost" type="button" style="display:none;">Отмена</button>',
      '  <div id="alv-gate-status" class="alv-status" aria-live="polite"></div>',
      '  <div class="alv-note" id="alv-gate-note">Интернет нужен только для первой активации.<br>Дальше приложение работает офлайн 30 дней + 7 дней grace.</div>',
      '</div>'
    ].join('');

    document.body.appendChild(gate);

    var input = gate.querySelector('#alv-key-input');
    var activate = gate.querySelector('#alv-activate-btn');
    var cancel = gate.querySelector('#alv-cancel-btn');
    var trialBtn = gate.querySelector('#alv-trial-btn');

    input.addEventListener('input', function () {
      var atEnd = input.selectionStart === input.value.length;
      var formatted = formatKeyInput(input.value);
      input.value = formatted;
      if (atEnd) {
        try { input.setSelectionRange(formatted.length, formatted.length); } catch (e) {}
      }
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        submitActivation();
      }
    });

    activate.addEventListener('click', submitActivation);
    if (trialBtn) trialBtn.addEventListener('click', startTrial);
    cancel.addEventListener('click', function () {
      if (gateMode !== 'change' || !hasUsableLicense()) return;
      hideGate();
      setGateStatus('', '');
      toast('Оставлен текущий ключ');
      refreshSettings();
    });

    return gate;
  }

  function showGate(mode, message) {
    buildGate();
    gateMode = mode || 'first';
    if (gateMode === 'change' && !hasUsableLicense()) gateMode = 'first';

    var title = gate.querySelector('#alv-gate-title');
    var text = gate.querySelector('#alv-gate-text');
    var input = gate.querySelector('#alv-key-input');
    var cancel = gate.querySelector('#alv-cancel-btn');
    var activate = gate.querySelector('#alv-activate-btn');
    var trialBtn = gate.querySelector('#alv-trial-btn');

    input.value = '';
    activate.disabled = false;
    activate.textContent = 'Активировать';
    gateBusy = false;

    if (gateMode === 'change') {
      title.textContent = 'Смена ключа';
      text.textContent = 'Введите новый ключ. Текущая лицензия продолжит действовать, если нажать «Отмена».';
      cancel.style.display = 'block';
    } else if (gateMode === 'expired') {
      title.textContent = 'Лицензия истекла';
      text.textContent = 'Срок действия истёк. Проверяем связь с сервером лицензий.';
      cancel.style.display = 'none';
    } else if (gateMode === 'blocked') {
      title.textContent = 'Лицензия заблокирована';
      text.textContent = 'Ключ отключён. Введите другой ключ или обратитесь к поставщику.';
      cancel.style.display = 'none';
    } else if (gateMode === 'invalid') {
      title.textContent = 'Требуется активация';
      text.textContent = 'Сессия недействительна. Введите ключ активации заново.';
      cancel.style.display = 'none';
    } else {
      title.textContent = 'Активация';
      text.textContent = 'Введите ключ активации. Ключ выдаётся один раз и привязывается к устройству.';
      cancel.style.display = 'none';
    }

    if (trialBtn) trialBtn.style.display = gateMode === 'first' ? 'block' : 'none';
    setGateStatus(message || '', message ? 'info' : '');
    gate.classList.add('alv-show');
    document.body.classList.add('alv-gate-open');

    setTimeout(function () {
      try { input.focus(); } catch (e) {}
    }, 80);
  }

  function hideGate() {
    if (!gate) return;
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) {}
    gate.classList.remove('alv-show');
    document.body.classList.remove('alv-gate-open');
    setGateStatus('', '');
  }

  function setGateStatus(text, kind) {
    if (!gate) return;
    var el = gate.querySelector('#alv-gate-status');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'alv-status' + (kind ? ' ' + kind : '');
  }

  function setGateBusy(busy) {
    gateBusy = busy;
    if (!gate) return;
    var btn = gate.querySelector('#alv-activate-btn');
    var input = gate.querySelector('#alv-key-input');
    var cancel = gate.querySelector('#alv-cancel-btn');
    var trialBtn = gate.querySelector('#alv-trial-btn');
    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? 'Проверяем…' : 'Активировать';
    }
    if (input) input.disabled = busy;
    if (cancel) cancel.disabled = busy;
    if (trialBtn) trialBtn.disabled = busy;
  }

  function mapApiError(result) {
    if (result.network) {
      return 'Нет связи с сервером лицензий. Для первой активации нужен интернет.';
    }
    var code = result.data && result.data.error;
    switch (code) {
      case 'INVALID_KEY':
        return 'Ключ введён не полностью. Формат: ALV-XXXXX-XXXXX-XXXXX-XXXXX.';
      case 'KEY_NOT_FOUND':
        return 'Ключ не найден. Проверьте символы и раскладку.';
      case 'LICENSE_DISABLED':
        return 'Ключ заблокирован. Обратитесь к поставщику.';
      case 'DEVICE_LIMIT':
        return 'Ключ уже активирован на другом устройстве. Нужен сброс устройства или новый ключ.';
      case 'RATE_LIMITED':
        return 'Слишком много попыток. Подождите несколько минут и повторите.';
      case 'INVALID_INSTALL_ID':
        return 'Ошибка идентификатора устройства. Перезапустите приложение.';
      case 'INVALID_DEVICE_ID':
        return 'Не удалось получить ID устройства. Перезапустите приложение.';
      case 'TRIAL_EXPIRED':
        return 'Пробный период закончился. Введите ключ активации.';
      case 'TRIAL_USED':
        return 'Пробный период уже использован на этом устройстве.';
      default:
        if (result.status >= 500) {
          return 'Сервер лицензий временно недоступен. Попробуйте позже.';
        }
        return 'Не удалось активировать ключ. Попробуйте ещё раз.';
    }
  }

  function submitActivation() {
    if (gateBusy) return;

    var input = gate.querySelector('#alv-key-input');
    var value = formatKeyInput(input.value);

    if (keyBody(value).length !== 20) {
      setGateStatus('Введите ключ полностью: ALV-XXXXX-XXXXX-XXXXX-XXXXX', 'error');
      return;
    }

    setGateBusy(true);
    setGateStatus('Проверяем ключ…', 'info');

    post('/activate', {
      key: value,
      installId: current.installId,
      appVersion: getAppVersion()
    }).then(function (result) {
      setGateBusy(false);

      if (!result.ok || !result.data || !result.data.ok) {
        setGateStatus(mapApiError(result), 'error');
        return;
      }

      var data = result.data;
      var expiresAt = toMs(data.expiresAt);
      if (!data.token || !expiresAt) {
        setGateStatus('Сервер вернул некорректный ответ. Попробуйте позже.', 'error');
        return;
      }

      saveState({
        token: data.token,
        expiresAt: expiresAt,
        lastCheckAt: Date.now(),
        hint: (data.license && data.license.hint) || current.hint || '',
        trial: false,
        activatedAt: current.activatedAt || Date.now()
      });

      hideGate();
      hideGraceBanner();
      refreshSettings();
      toast('Лицензия активирована до ' + formatDate(expiresAt));
    }).catch(function () {
      setGateBusy(false);
      setGateStatus('Не удалось связаться с сервером. Проверьте интернет.', 'error');
    });
  }

  function startTrial() {
    if (gateBusy) return;

    var deviceId = '';
    try {
      if (window.AndroidApp && typeof window.AndroidApp.getDeviceId === 'function') {
        deviceId = String(window.AndroidApp.getDeviceId() || '').trim();
      }
    } catch (e) {}

    if (!deviceId) {
      setGateStatus('Пробный период доступен только в приложении.', 'error');
      return;
    }

    setGateBusy(true);
    setGateStatus('Активируем пробный период…', 'info');

    post('/trial', {
      deviceId: deviceId,
      installId: current.installId,
      appVersion: getAppVersion()
    }).then(function (result) {
      setGateBusy(false);

      if (!result.ok || !result.data || !result.data.ok) {
        if (result.data && result.data.error === 'TRIAL_EXPIRED') {
          var trialBtn = gate.querySelector('#alv-trial-btn');
          if (trialBtn) trialBtn.style.display = 'none';
        }
        setGateStatus(mapApiError(result), 'error');
        return;
      }

      var data = result.data;
      var expiresAt = toMs(data.expiresAt);
      if (!data.token || !expiresAt) {
        setGateStatus('Сервер вернул некорректный ответ. Попробуйте позже.', 'error');
        return;
      }

      saveState({
        token: data.token,
        expiresAt: expiresAt,
        lastCheckAt: Date.now(),
        trial: true,
        hint: '',
        activatedAt: current.activatedAt || Date.now()
      });

      hideGate();
      refreshSettings();
      var days = Math.max(1, Math.ceil((expiresAt - Date.now()) / 86400000));
      toast('Пробный период активирован: ' + days + ' дн.');
    }).catch(function () {
      setGateBusy(false);
      setGateStatus('Не удалось связаться с сервером. Проверьте интернет.', 'error');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Проверка токена                                                     */
  /* ------------------------------------------------------------------ */

  function checkNow() {
    if (!current.token) {
      return Promise.resolve({ invalid: true, status: 401 });
    }

    return post('/check', {
      token: current.token,
      installId: current.installId
    }).then(function (result) {
      if (result.network) return { network: true };

      if (result.ok && result.data && result.data.ok) {
        saveState({
          token: result.data.token || current.token,
          expiresAt: toMs(result.data.expiresAt),
          lastCheckAt: Date.now(),
          hint: (result.data.license && result.data.license.hint) || current.hint || ''
        });
        hideGraceBanner();
        refreshSettings();
        return { ok: true };
      }

      if (result.status === 401) {
        clearToken();
        return { invalid: true, status: 401 };
      }
      if (result.status === 403) {
        if (result.data && result.data.error === 'TRIAL_EXPIRED') {
          saveState({ expiresAt: 0, trial: true, lastCheckAt: Date.now() });
          return { trialExpired: true, status: 403 };
        }
        clearToken();
        return { blocked: true, status: 403 };
      }

      return { server: true, status: result.status };
    }).catch(function () {
      return { network: true };
    });
  }

  function backgroundCheck() {
    checkNow().then(function (result) {
      if (result.invalid) {
        showGate('invalid', 'Сессия недействительна. Введите ключ активации.');
      } else if (result.trialExpired) {
        showGate('invalid', 'Пробный период закончился. Введите ключ активации.');
      } else if (result.blocked) {
        showGate('blocked', 'Ключ заблокирован.');
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Grace-баннер                                                        */
  /* ------------------------------------------------------------------ */

  function ensureGraceBanner() {
    var banner = document.getElementById('alv-grace-banner');
    if (banner) return banner;

    banner = document.createElement('div');
    banner.id = 'alv-grace-banner';
    banner.innerHTML = '<span id="alv-grace-text"></span>' +
      '<button id="alv-grace-check" type="button">Проверить</button>';
    document.body.appendChild(banner);

    banner.querySelector('#alv-grace-check').addEventListener('click', function () {
      var btn = banner.querySelector('#alv-grace-check');
      btn.disabled = true;
      btn.textContent = 'Проверяем…';

      checkNow().then(function (result) {
        btn.disabled = false;
        btn.textContent = 'Проверить';

        if (result.ok) {
          hideGraceBanner();
          toast('Лицензия продлена до ' + formatDate(current.expiresAt));
          return;
        }
        if (result.invalid) {
          hideGraceBanner();
          showGate('invalid', 'Сессия недействительна. Введите ключ активации.');
          return;
        }
        if (result.blocked) {
          hideGraceBanner();
          showGate('blocked', 'Ключ заблокирован.');
          return;
        }
        updateGraceBanner('Нет связи с сервером. Офлайн-режим ещё ' +
          graceDaysLeft(current, Date.now()) + ' дн.');
      });
    });

    return banner;
  }

  function updateGraceBanner(text) {
    var banner = ensureGraceBanner();
    var label = banner.querySelector('#alv-grace-text');
    if (label) label.textContent = text;
    banner.classList.add('alv-show');
  }

  function showGraceBanner() {
    var days = graceDaysLeft(current, Date.now());
    if (days <= 0) return;
    updateGraceBanner('Офлайн-режим · лицензия истекла, осталось ' + days + ' дн.');
  }

  function hideGraceBanner() {
    var banner = document.getElementById('alv-grace-banner');
    if (banner) banner.classList.remove('alv-show');
  }

  /* ------------------------------------------------------------------ */
  /* Настройки                                                           */
  /* ------------------------------------------------------------------ */

  function mountSettingsCard() {
    if (document.getElementById('alv-license-card')) return;

    var host = document.querySelector('#view-settings .container');
    if (!host) return;

    var title = host.querySelector('h2');
    if (!title) return;

    var card = document.createElement('div');
    card.id = 'alv-license-card';
    card.className = 'form-card';
    card.style.cssText = 'margin-bottom:20px;padding:15px 18px;';
    card.innerHTML = [
      '<div class="alv-card-row">',
      '  <div style="min-width:0;">',
      '    <div class="alv-card-label">ЛИЦЕНЗИЯ</div>',
      '    <div class="alv-card-status" id="alv-card-status">Проверка…</div>',
      '    <div class="alv-card-hint" id="alv-card-hint"></div>',
      '  </div>',
      '  <button class="alv-card-btn" id="alv-card-change" type="button">Сменить ключ</button>',
      '</div>'
    ].join('');

    title.insertAdjacentElement('afterend', card);

    card.querySelector('#alv-card-change').addEventListener('click', function () {
      if (gateBusy) return;
      showGate(current.token ? 'change' : 'first');
    });

    refreshSettings();
  }

  function refreshSettings() {
    var card = document.getElementById('alv-license-card');
    if (!card) {
      mountSettingsCard();
      card = document.getElementById('alv-license-card');
      if (!card) return;
    }

    var status = statusInfo(current, Date.now());
    var statusEl = card.querySelector('#alv-card-status');
    var hintEl = card.querySelector('#alv-card-hint');
    var button = card.querySelector('#alv-card-change');

    if (statusEl) {
      statusEl.textContent = status.text;
      statusEl.style.color = status.color;
    }
    if (hintEl) {
      hintEl.textContent = current.trial ? 'Пробный период' : (current.hint ? 'Ключ ••••-' + current.hint : '');
    }
    if (button) {
      button.textContent = (current.token && !current.trial) ? 'Сменить ключ' : 'Ввести ключ';
    }
  }

  function watchSettingsView() {
    var view = document.getElementById('view-settings');
    if (!view || typeof MutationObserver === 'undefined') return;

    var observer = new MutationObserver(function () {
      if (!view.classList.contains('hidden')) {
        mountSettingsCard();
        refreshSettings();
      }
    });
    observer.observe(view, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
  }

  /* ------------------------------------------------------------------ */
  /* Вспомогательное                                                     */
  /* ------------------------------------------------------------------ */

  function getAppVersion() {
    try {
      if (window.AndroidApp && typeof window.AndroidApp.getAppVersion === 'function') {
        return String(window.AndroidApp.getAppVersion());
      }
    } catch (e) {}

    var match = /ALVENIMA\/?([0-9.]+)/i.exec(navigator.userAgent || '');
    return match ? match[1] : 'android-webview';
  }

  function toast(message) {
    var old = document.getElementById('alv-license-toast');
    if (old) old.remove();
    if (toastTimer) clearTimeout(toastTimer);

    var el = document.createElement('div');
    el.id = 'alv-license-toast';
    el.className = 'alv-toast';
    el.textContent = message;
    document.body.appendChild(el);

    toastTimer = setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3500);
  }

  /* ------------------------------------------------------------------ */
  /* Запуск                                                              */
  /* ------------------------------------------------------------------ */

  function init() {
    injectStyles();
    storageOk = probeStorage();
    current = loadState();
    ensureInstallId();

    // Убираем старую debug-заглушку, чтобы открылся trial.
    if (current.token === 'debug-build') {
      saveState({ token: null, expiresAt: 0, lastCheckAt: 0, trial: false });
    }

    buildGate();
    mountSettingsCard();
    watchSettingsView();

    var now = Date.now();
    var status = statusInfo(current, now);

    if (status.key === 'none') {
      showGate('first', storageOk ? '' : 'Хранилище недоступно: активация не сохранится после перезапуска.');
      return;
    }

    if (status.key === 'trial_expired') {
      showGate('invalid', 'Пробный период закончился. Введите ключ активации.');
      return;
    }

    if (status.key === 'trial') {
      refreshSettings();
      if (now - Number(current.lastCheckAt || 0) > CHECK_EVERY_MS) {
        backgroundCheck();
      }
      return;
    }

    if (status.key === 'active') {
      refreshSettings();
      if (now - Number(current.lastCheckAt || 0) > CHECK_EVERY_MS) {
        backgroundCheck();
      }
      return;
    }

    if (status.key === 'grace') {
      refreshSettings();
      showGraceBanner();

      checkNow().then(function (result) {
        if (result.ok) {
          toast('Лицензия продлена до ' + formatDate(current.expiresAt));
        } else if (result.invalid) {
          hideGraceBanner();
          showGate('invalid', 'Сессия недействительна. Введите ключ активации.');
        } else if (result.blocked) {
          hideGraceBanner();
          showGate('blocked', 'Ключ заблокирован.');
        } else if (result.network) {
          refreshSettings();
        }
      });
      return;
    }

    // expired: сначала показываем экран, но сразу пробуем продлить.
    showGate('expired', 'Проверяем связь с сервером лицензий…');
    checkNow().then(function (result) {
      if (result.ok) {
        hideGate();
        toast('Лицензия продлена до ' + formatDate(current.expiresAt));
      } else if (result.invalid) {
        gateMode = 'invalid';
        showGate('invalid', 'Сессия недействительна. Введите ключ активации.');
      } else if (result.blocked) {
        gateMode = 'blocked';
        showGate('blocked', 'Ключ заблокирован.');
      } else if (result.network) {
        setGateStatus('Нет связи с сервером. Введите ключ или повторите позже.', 'error');
      } else {
        setGateStatus('Сервер временно недоступен. Попробуйте позже.', 'error');
      }
    });
  }

  // license.js подключён в конце body: нужные узлы уже разобраны.
  // Запускаемся сразу, чтобы экран активации не мигал поверх готового UI.
  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }

  // Android-кнопка «Назад» не должна уводить из-под экрана активации.
  window.addEventListener('load', function () {
    var original = window.handleAndroidBack;
    if (typeof original !== 'function' || original.__alvGuarded) return;
    var guarded = function () {
      if (gate && gate.classList.contains('alv-show')) return true;
      return original.apply(this, arguments);
    };
    guarded.__alvGuarded = true;
    window.handleAndroidBack = guarded;
  });

  // Небольшой публичный API для отладки и ручного обновления из консоли.
  window.AlvenimaLicense = {
    status: function () { return statusInfo(current, Date.now()); },
    refresh: function () { return checkNow(); },
    showActivation: function () { showGate(current.token ? 'change' : 'first'); },
    formatKey: formatKeyInput,
    isLicenseKey: isLicenseKey,
    _test: {
      formatKeyInput: formatKeyInput,
      keyBody: keyBody,
      statusInfo: statusInfo,
      graceDaysLeft: graceDaysLeft,
      toMs: toMs
    }
  };
})();
