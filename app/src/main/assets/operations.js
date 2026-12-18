/* ============================================================
   ALVENIMA ERP — operations.js
   Единый экран операций: купил / продал / оплатил / получил.
   Работает поверх app.js, warehouse-core.js и dashboard.js.
   ============================================================ */
(function () {
    'use strict';

    const TYPES = {
        buy: {
            title: 'Купил товар',
            icon: '📦',
            color: '#2ea8ff',
            fields: [
                { id: 'op-name', label: 'Товар', type: 'text', placeholder: 'Например, цемент' },
                { id: 'op-qty', label: 'Количество', type: 'number', placeholder: '10' },
                { id: 'op-unit', label: 'Единица', type: 'text', placeholder: 'меш.' },
                { id: 'op-category', label: 'Категория', type: 'text', placeholder: 'Товары' },
                { id: 'op-buy', label: 'Цена закупки', type: 'number', placeholder: '350' },
                { id: 'op-pay', label: 'Оплата', type: 'select', options: [['cash', 'Наличными'], ['card', 'Картой'], ['safe', 'В сейф'], ['debt', 'В долг']] },
                { id: 'op-supplier', label: 'Поставщик', type: 'select', options: [] },
                { id: 'op-sale', label: 'Цена продажи', type: 'number', placeholder: '450' }
            ]
        },
        sell: {
            title: 'Продал товар',
            icon: '💰',
            color: '#00ff88',
            fields: [
                { id: 'op-name', label: 'Товар', type: 'text', placeholder: 'Например, цемент' },
                { id: 'op-qty', label: 'Количество', type: 'number', placeholder: '5' },
                { id: 'op-unit', label: 'Единица', type: 'text', placeholder: 'меш.' },
                { id: 'op-sale', label: 'Цена продажи', type: 'number', placeholder: '500' },
                { id: 'op-method', label: 'Оплата', type: 'select', options: [['cash', 'Наличными'], ['card', 'Картой']] }
            ]
        },
        pay: {
            title: 'Оплатил',
            icon: '💸',
            color: '#ff6b6b',
            fields: [
                { id: 'op-category', label: 'Кому / за что', type: 'text', placeholder: 'Поставщику' },
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '5000' },
                { id: 'op-method', label: 'Способ оплаты', type: 'select', options: [['cash', 'Наличными'], ['card', 'Картой'], ['safe', 'Из сейфа']] },
                { id: 'op-supplier', label: 'Поставщик (если платим ему)', type: 'select', options: [] },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'Необязательно' }
            ]
        },
        receive: {
            title: 'Получил',
            icon: '💵',
            color: '#00ff88',
            fields: [
                { id: 'op-category', label: 'От кого / за что', type: 'text', placeholder: 'Заказчик' },
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '20000' },
                { id: 'op-method', label: 'Способ оплаты', type: 'select', options: [['cash', 'Наличными'], ['card', 'Картой'], ['safe', 'В сейф']] },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'Необязательно' }
            ]
        },
        salary: {
            title: 'Зарплата',
            icon: '👷',
            color: '#ffd54a',
            fields: [
                { id: 'op-category', label: 'Кому', type: 'text', placeholder: 'Иванов' },
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '3000' },
                { id: 'op-method', label: 'Способ оплаты', type: 'select', options: [['cash', 'Наличными'], ['card', 'Картой'], ['safe', 'В сейф']] },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'За неделю' }
            ]
        },
        capital: {
            title: 'Внёс владелец',
            icon: '👤',
            color: '#00ff88',
            fields: [
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '10000' },
                { id: 'op-method', label: 'Куда', type: 'select', options: [['safe', 'В сейф']] },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'На закупку' }
            ]
        },
        withdraw: {
            title: 'Забрал владелец',
            icon: '👤',
            color: '#ff6b6b',
            fields: [
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '5000' },
                { id: 'op-method', label: 'Откуда', type: 'select', options: [['safe', 'Из сейфа'], ['cash', 'Из кассы']] },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'На личные' }
            ]
        },
        incassation: {
            title: 'Инкассация',
            icon: '🏦',
            color: '#ffd54a',
            fields: [
                { id: 'op-amount', label: 'Сумма', type: 'number', placeholder: '5000' },
                { id: 'op-inc-to', label: 'Куда', type: 'select', options: [['bank', 'В банк'], ['safe', 'В сейф'], ['owner', 'Владельцу']] },
                { id: 'op-inc-by', label: 'Кто сдал', type: 'select', options: [['staff', 'Сотрудник (смена)'], ['owner', 'Владелец']] },
                { id: 'op-inc-accept', label: 'Принял (ФИО)', type: 'text', placeholder: 'Инкассатор Иванов' },
                { id: 'op-inc-bag', label: 'Сумка / квитанция', type: 'text', placeholder: '№-1' },
                { id: 'op-comment', label: 'Комментарий', type: 'text', placeholder: 'Необязательно' }
            ]
        },
        writeoff: {
            title: 'Списал товар',
            icon: '📤',
            color: '#ffd54a',
            fields: [
                { id: 'op-name', label: 'Товар', type: 'text', placeholder: 'Цемент' },
                { id: 'op-qty', label: 'Количество', type: 'number', placeholder: '2' },
                { id: 'op-unit', label: 'Единица', type: 'text', placeholder: 'меш.' },
                { id: 'op-comment', label: 'Причина', type: 'text', placeholder: 'Брак / расход' }
            ]
        }
    };

    let activeType = '';

    function esc(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function money(v) {
        try {
            return (Number(v) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + currencySymbol();
        } catch (e) {
            return String(Number(v) || 0);
        }
    }

    function getFin() {
        return (typeof financeData !== 'undefined' && Array.isArray(financeData)) ? financeData : [];
    }

    function persistFin() {
        try {
            localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
        } catch (e) {}
    }

    function ensureStyle() {
        if (document.getElementById('ops-style')) return;
        const st = document.createElement('style');
        st.id = 'ops-style';
        st.textContent = `
.ops-wrap{width:100%;max-width:var(--app-max, 560px);margin:0 auto;padding:0 16px 24px;box-sizing:border-box;overflow-x:hidden;}
#view-operations,#view-cash,#view-tabs,#view-receipts,#view-catalog,#view-shifts{width:100%;}
.ops-head{display:block;padding:8px 0 12px;}
.ops-head h2{margin:0;font-size:24px;line-height:1.15;color:#fff;}
.ops-head .sub{font-size:11px;color:#8a949c;margin-top:3px;}
.ops-back{display:inline-flex;align-items:center;min-height:44px;background:none;border:none;color:#00c2ff;font-size:15px;padding:8px 0;margin:0 0 7px;cursor:pointer;}
.ops-catalog{display:flex;flex-direction:column;gap:8px;}
.ops-catalog-row{display:flex;align-items:center;gap:10px;padding:12px;background:#141414;border:1px solid #242424;border-radius:12px;}
.ops-catalog-row .nm{flex:1;min-width:0;}
.ops-catalog-row .nm b{display:block;color:#fff;font-size:14px;overflow-wrap:anywhere;}
.ops-catalog-row .nm span{display:block;color:#7d8a94;font-size:10px;margin-top:2px;}
.ops-catalog-row .prices{display:flex;flex-direction:column;gap:2px;font-size:10px;color:#b8c3cb;white-space:nowrap;}
.ops-catalog-row .prices span:last-child{color:#00ff88;}
.ops-catalog-row .edit{width:34px;height:34px;border-radius:8px;border:1px solid #2e4a5a;background:#12212a;color:#00c2ff;cursor:pointer;font-size:16px;}
/* Open tables and table hold are bar-only. */
html:not([data-app-mode="bar"]) #ops-tabs,
html:not([data-app-mode="bar"]) .cash-actions { display:none !important; }
html[data-app-mode="bar"] #ops-tabs { display:flex !important; }
html[data-app-mode="bar"] .cash-actions { display:grid !important; }
.cash-actions{grid-template-columns:minmax(0,1fr) 94px;gap:8px;margin:0 0 10px;}
.cash-actions .ops-receipts{margin-bottom:0;min-height:68px;}
.cash-hold-btn{justify-content:center;text-align:center;font-size:15px;font-weight:800;line-height:1.25;padding:12px 10px;}
.cash-tabs-btn{flex-direction:column;justify-content:center;gap:2px;padding:8px 6px;text-align:center;}
.cash-tabs-btn .ct-label{font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:#9fe8ff;}
.cash-tabs-btn .ct-count{font-size:20px;font-weight:800;line-height:1;color:#00ff88;}
.cash-tabs-btn.has-tables{border-color:#00c2ff;background:#0d2a33;}
.ops-balance{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#141414;border:1px solid #262626;border-radius:14px;padding:12px 8px;margin-bottom:12px;}
.ops-balance .cell{text-align:center;min-width:0;}
.ops-balance .label{font-size:9px;color:#b8c3cb;text-transform:uppercase;letter-spacing:.4px;}
.ops-balance .value{font-size:14px;font-weight:800;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ops-balance .income{color:#00ff88;}
.ops-balance .expense{color:#ff6b6b;}
.ops-balance .stock{color:#2ea8ff;}
.ops-balance .total{color:#ffd54a;}
.ops-hint{font-size:10px;color:#7d8a94;line-height:1.4;margin:-4px 2px 12px;}
.ops-supplier{margin:-4px 0 10px;}
.ops-money{grid-template-columns:repeat(3,1fr) !important;}
.ops-money2{grid-template-columns:1fr 1fr !important;margin-top:-4px;}
.ops-money .label{font-size:11px;letter-spacing:.2px;}
.ops-money .value{font-size:15px;margin-top:5px;}
.ops-supplier-btn{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:48px;padding:12px 14px;border-radius:12px;border:1px solid #2e4a5a;background:#12212a;color:#9fe8ff;font-size:14px;font-weight:700;cursor:pointer;}
.ops-quick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px;}
.ops-quick button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;text-align:center;padding:10px 6px;aspect-ratio:1/1;width:100%;max-width:124px;justify-self:center;border-radius:16px;border:1px solid #2e4a5a;background:#141414;color:#fff;font-size:12px;font-weight:800;line-height:1.15;cursor:pointer;}
.ops-quick button .ico{font-size:30px;line-height:1;}
.ops-quick button:active{transform:scale(.97);}
.ops-feed-title{font-size:12px;color:#b8c3cb;text-transform:uppercase;letter-spacing:1px;margin:8px 0;}
.ops-row{display:flex;gap:10px;align-items:center;padding:12px;border-radius:12px;background:#141414;border:1px solid #242424;margin-bottom:8px;cursor:pointer;}
.ops-row .ico{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:#1d1d24;font-size:17px;flex:none;}
.ops-row .main{flex:1;min-width:0;}
.ops-row .title{font-size:14px;font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ops-row .sub{font-size:11px;color:#8a949c;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ops-row .amount{font-size:14px;font-weight:800;white-space:nowrap;}
.ops-empty{text-align:center;color:#667;font-size:13px;padding:24px 0;}
.ops-year-head{width:100%;display:flex;justify-content:space-between;align-items:center;background:#0d2a33;border:1px solid #00c2ff;border-radius:12px;padding:13px 14px;margin:12px 0 8px;color:#00e0ff;font-size:16px;font-weight:800;cursor:pointer;box-sizing:border-box;}
.ops-month-head{display:flex;justify-content:space-between;align-items:center;background:#141414;border:1px solid #2e4a5a;border-radius:12px;padding:12px 14px;margin:0 0 8px 12px;width:calc(100% - 12px);color:#fff;font-size:15px;font-weight:700;cursor:pointer;box-sizing:border-box;}
.ops-tri{font-size:12px;color:#9fe8ff;}
.ops-day-head{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#101c22;border:1px solid #2e6a86;border-left:3px solid #00c2ff;border-radius:12px;padding:12px 14px;margin:8px 0 6px 24px;width:calc(100% - 24px);color:#fff;font-size:15px;font-weight:800;cursor:pointer;box-sizing:border-box;}
.ops-day-left{min-width:0;text-align:left;}
.ops-day-date{font-size:16px;font-weight:800;color:#fff;}
.ops-day-sub{font-size:10px;color:#7d8a94;margin-top:3px;font-weight:600;}
.ops-day-right{display:flex;align-items:center;gap:10px;}
.ops-day-right b{font-size:14px;font-weight:800;white-space:nowrap;}
.ops-day-arrow{color:#00c2ff;font-size:12px;}
.ops-day-body{border-left:2px solid #2e6a86;margin:0 0 10px 34px;padding-left:8px;}
.ops-overlay{position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:100010;display:flex;align-items:flex-end;justify-content:center;padding:0;}
.ops-sheet{width:100%;max-width:560px;max-height:92dvh;overflow:auto;background:#151515;border:1px solid #2e2e35;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box;color:#fff;}
.ops-sheet-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;}
.ops-sheet-head h3{margin:0;font-size:18px;color:#fff;}
.ops-close{width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:none;background:#1b1b21;border-radius:10px;color:#ff6b6b;font-size:24px;line-height:1;cursor:pointer;}
.ops-field{margin-bottom:12px;}
.ops-field label{display:block;font-size:11px;color:#b8c3cb;margin-bottom:5px;}
.ops-field input,.ops-field select{width:100%;padding:12px;border-radius:10px;border:1px solid #333;background:#0f0f14;color:#fff;font-size:16px;box-sizing:border-box;}
.ops-field input:focus,.ops-field select:focus{outline:none;border-color:#00c2ff;}
.ops-profit{display:none;grid-template-columns:repeat(3,1fr);gap:6px;padding:10px;border-radius:10px;background:#0f1418;border:1px solid #22303a;margin:4px 0 10px;}
.ops-profit.show{display:grid;}
.ops-profit .cell{text-align:center;min-width:0;}
.ops-profit .lbl{font-size:9px;color:#b8c3cb;text-transform:uppercase;letter-spacing:.3px;}
.ops-profit .val{font-size:13px;font-weight:800;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ops-profit .buy{color:#ff9b9b;}
.ops-profit .sell{color:#9fe8ff;}
.ops-profit .profit{color:#00ff88;}
.ops-profit .profit.bad{color:#ff6b6b;}
.mode-overlay{position:fixed;inset:0;background:#050608;z-index:200000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;}
.mode-logo{font-size:30px;font-weight:900;letter-spacing:2px;color:#fff;text-shadow:0 0 14px #00c2ff;margin-bottom:8px;}
.mode-sub{font-size:13px;color:#a9b4bc;letter-spacing:1px;text-transform:uppercase;margin-bottom:26px;}
.mode-cards{display:flex;flex-direction:column;gap:12px;width:100%;max-width:380px;}
.mode-card{display:flex;align-items:center;gap:14px;padding:16px;border-radius:16px;border:1px solid #2e4a5a;background:#101820;color:#fff;text-align:left;cursor:pointer;}
.mode-card .ico{font-size:26px;width:42px;text-align:center;}
.mode-card > span:nth-child(2){flex:1;min-width:0;}
.mode-card .t{display:block;font-size:17px;font-weight:800;}
.mode-card .d{display:block;font-size:13px;color:#a9b4bc;margin-top:4px;line-height:1.4;}
.mode-card:active{transform:scale(.98);}
.mode-note{font-size:12.5px;color:#8a949c;text-align:center;margin-top:18px;line-height:1.55;max-width:380px;}
.model-gap-overlay{position:fixed;inset:0;background:rgba(4,7,10,.96);z-index:200001;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;}
.model-gap-card{width:100%;max-width:400px;background:#151515;border:1px solid #3a3a44;border-radius:16px;padding:20px;box-sizing:border-box;color:#fff;}
.model-gap-title{font-size:18px;font-weight:800;color:#00c2ff;margin-bottom:8px;}
.model-gap-text{font-size:13px;color:#c7d0d6;line-height:1.5;margin-bottom:16px;}
.model-gap-btn{width:100%;padding:13px;border-radius:11px;font-size:14px;font-weight:800;cursor:pointer;margin-bottom:8px;border:none;}
.model-gap-btn.retry{background:#00c2ff;color:#001018;}
.model-gap-btn.later{background:#222;border:1px solid #444;color:#cfd8de;}
.ops-mode-card{background:#141414;border:1px solid #2e4a5a;border-radius:14px;padding:12px 14px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;gap:10px;}
.ops-mode-card .lbl{font-size:10px;color:#b8c3cb;text-transform:uppercase;letter-spacing:.5px;}
.ops-mode-card .val{font-size:14px;font-weight:800;color:#fff;margin-top:3px;}
.ops-mode-card button{padding:8px 10px;border-radius:9px;border:1px solid #00c2ff;background:#0d2a33;color:#00e0ff;font-size:11px;font-weight:800;cursor:pointer;}
.ops-save{width:100%;min-height:52px;padding:16px;border-radius:12px;border:none;background:#00c2ff;color:#001018;font-size:16px;font-weight:800;cursor:pointer;margin-top:8px;}
.ops-type-list{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.ops-type-list button{padding:13px 10px;border-radius:11px;border:1px solid #333;background:#1b1b21;color:#fff;font-size:13px;font-weight:700;text-align:left;cursor:pointer;}
.ops-shift{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;background:#141414;border:1px solid #2e4a5a;border-radius:14px;padding:12px 14px;margin-bottom:10px;}
.ops-shift .shift-info{flex:1;min-width:0;}
.ops-shift .shift-cashier{font-size:13px;font-weight:700;color:#e8eef2;line-height:1.25;margin-top:2px;overflow-wrap:anywhere;}
.ops-shift .shift-sum{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:5px;}
.ops-shift .shift-sum span{font-size:10px;color:#b8c3cb;text-transform:uppercase;letter-spacing:.4px;white-space:nowrap;}
.ops-shift .shift-sum b{font-size:14px;font-weight:800;color:#fff;white-space:nowrap;font-variant-numeric:tabular-nums;}
.ops-shift .shift-sum b.neg{color:#ff6b6b;}
.ops-shift .shift-checks{margin-top:6px;}
.ops-shift .lbl{font-size:10px;color:#b8c3cb;text-transform:uppercase;letter-spacing:.5px;}
.ops-shift .val{font-size:14px;font-weight:800;color:#fff;margin-top:3px;}
.ops-shift .val.open{color:#00ff88;}
.ops-shift .val.closed{color:#ff6b6b;}
.ops-shift button{padding:10px 12px;border-radius:10px;border:1px solid #00c2ff;background:#0d2a33;color:#00e0ff;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;}
.shift-report-row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #242424;font-size:13px;color:#ccc;}
.shift-report-row:last-child{border-bottom:none;}
.shift-report-row b{color:#fff;}
.ops-cash{width:100%;min-height:52px;padding:16px;border-radius:12px;border:1px solid #00c2ff;background:#0d2a33;color:#00e0ff;font-size:15px;font-weight:800;cursor:pointer;margin-bottom:8px;}
.ops-receipts{width:100%;min-height:52px;padding:14px;border-radius:12px;border:1px solid #2e4a5a;background:#12212a;color:#9fe8ff;font-size:14px;font-weight:700;cursor:pointer;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left;}
.ops-receipts .ops-badge{color:#fff;font-size:12px;font-weight:800;white-space:nowrap;text-align:right;}
.ops-receipts .ops-badge small{display:block;color:#8a949c;font-size:10px;font-weight:600;margin-top:2px;}
.receipt-brand{text-align:center;margin:2px 0 12px;}
.receipt-brand img{max-height:46px;max-width:140px;object-fit:contain;margin-bottom:6px;}
.receipt-brand .rb-name{font-size:16px;font-weight:800;color:#fff;}
.receipt-brand .rb-addr{font-size:12px;color:#9aa;margin-top:3px;}
.receipt-brand .rb-age{display:inline-block;margin-top:6px;padding:2px 8px;border:1px solid #ff6b6b;border-radius:6px;color:#ff9b9b;font-size:11px;font-weight:800;}
.receipt-items{display:flex;flex-direction:column;gap:6px;margin:12px 0;}
.receipt-items-head{display:grid;grid-template-columns:minmax(0,1fr) 30px 60px 72px;gap:6px;padding:0 8px;font-size:10px;color:#8a949c;text-transform:uppercase;letter-spacing:.4px;}
.receipt-item{display:grid;grid-template-columns:minmax(0,1fr) 30px 60px 72px;gap:6px;align-items:start;padding:9px 8px;border-radius:8px;background:#111;font-size:12px;color:#ddd;}
.receipt-item b{color:#fff;}
.receipt-item .ri-name{min-width:0;overflow-wrap:anywhere;word-break:break-word;}
.receipt-item .ri-qty{text-align:center;color:#9aa;white-space:nowrap;}
.receipt-item .ri-price{text-align:right;color:#9aa;white-space:nowrap;}
.receipt-item .ri-sum{text-align:right;color:#fff;font-weight:700;white-space:nowrap;}
.receipt-item .receipt-return-btn{margin-left:0;padding:2px 6px;font-size:11px;}
.receipt-item .receipt-returned{margin-left:0;font-size:9px;}
.receipt-meta{font-size:12px;color:#9aa;margin-bottom:10px;}
.receipt-return-btn{margin-left:8px;padding:4px 8px;border-radius:7px;border:1px solid #ff9b9b;background:#2a1010;color:#ffd6d6;font-size:12px;cursor:pointer;}
.receipt-returned{font-size:10px;color:#8a949c;margin-left:6px;}
.receipt-text{width:100%;min-height:220px;padding:12px;border-radius:10px;border:1px solid #333;background:#0f0f14;color:#fff;font-size:13px;line-height:1.5;box-sizing:border-box;resize:vertical;}
.cash-products{display:flex;flex-direction:column;gap:6px;max-height:210px;overflow:auto;margin-bottom:12px;}
.cash-product{display:flex;align-items:center;gap:8px;min-height:58px;padding:12px 14px;border-radius:10px;background:#141414;border:1px solid #242424;cursor:pointer;}
.cash-product .nm{flex:1;min-width:0;}
.cash-product .name{font-size:13px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.cash-product .stock{font-size:10px;color:#8a949c;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.cash-product .price{flex:0 0 auto;font-size:12px;color:#00ff88;font-weight:700;white-space:nowrap;}
.cash-product.out{opacity:.45;filter:grayscale(1);border-style:dashed;cursor:not-allowed;}
.cash-product.out .stock{color:#ff6b6b;}
.cash-product.out .price{color:#8a949c;}
.cash-cart-head{display:flex;justify-content:space-between;font-size:11px;color:#b8c3cb;text-transform:uppercase;letter-spacing:1px;margin:10px 0 6px;}
.cash-cart{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow:auto;overflow-x:hidden;}
.cash-line{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:10px;background:#111;border:1px solid #242424;min-width:0;}
.cash-line .nm{flex:1;min-width:0;}
.cash-line .nm .t{font-size:13px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.cash-line .nm .left{font-size:10px;color:#8a949c;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.cash-line .qty{display:flex;align-items:center;gap:6px;}
.cash-line .qty button{width:44px;height:44px;border-radius:10px;border:1px solid #3a4650;background:#1b1b21;color:#fff;font-size:22px;line-height:1;cursor:pointer;}
.cash-line .qty span{min-width:34px;text-align:center;font-size:15px;font-weight:600;}
.cash-line .sum{font-size:13px;font-weight:700;color:#00ff88;white-space:nowrap;flex:0 0 auto;}
.cash-discount{display:flex;justify-content:space-between;align-items:center;padding:10px 2px;color:#ffd54a;font-size:14px;}
.cash-discount button{min-height:44px;padding:10px 16px;border-radius:10px;border:1px solid #555;background:#1b1b21;color:#fff;font-size:14px;font-weight:700;cursor:pointer;}
.cash-total{display:flex;justify-content:space-between;align-items:center;padding:14px 2px;font-size:15px;color:#fff;border-top:1px solid #262626;margin-top:10px;}
.cash-total b{font-size:20px;color:#00ff88;}
.cash-pay{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.cash-pay button{min-height:56px;padding:16px;border-radius:11px;border:none;font-size:15px;font-weight:800;cursor:pointer;}
.cash-pay .cash{background:#00ff88;color:#001b0d;}
.cash-pay .card{background:#00c2ff;color:#001018;}
.cash-receipt-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.cash-receipt-actions button{min-height:52px;padding:10px 4px;border-radius:11px;border:1px solid #2e4a5a;background:#12212a;color:#9fe8ff;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;}
.cash-status{min-height:18px;font-size:12px;color:#ffd54a;text-align:center;margin-top:8px;}
.cash-empty{text-align:center;color:#667;font-size:12px;padding:14px 0;}
.tab-row{display:flex;align-items:center;gap:10px;padding:15px 14px;border-radius:14px;background:#141414;border:1px solid #2e4a5a;margin-bottom:8px;cursor:pointer;}
.tab-row .num{width:44px;height:44px;border-radius:12px;background:#0d2a33;border:1px solid #00c2ff;color:#00e0ff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;flex:none;}
.tab-row .main{flex:1;min-width:0;}
.tab-row .title{font-size:14px;font-weight:800;color:#fff;}
.tab-row .sub{font-size:11px;color:#8a949c;margin-top:3px;}
.tab-row .sum{font-size:14px;font-weight:800;color:#00ff88;white-space:nowrap;}
@media (max-width:380px){.ops-wrap{padding-left:12px;padding-right:12px;}.ops-quick button{font-size:11px;padding:8px 4px;}.ops-quick button .ico{font-size:26px;}.ops-balance{grid-template-columns:repeat(3,1fr);}.ops-balance .value{font-size:11px;}.cash-pay button{font-size:14px;padding:14px;}.cash-receipt-actions button{font-size:11px;padding:9px 2px;}}
`;
        document.head.appendChild(st);
    }

    function ensureScreen() {
        let view = document.getElementById('view-operations');
        if (view) return view;

        view = document.createElement('div');
        view.id = 'view-operations';
        view.className = 'hidden';
        view.innerHTML = `
<div class="ops-wrap">
    <div class="ops-head">
        <button type="button" class="ops-back" id="ops-back">← Назад</button>
        <div><h2>Операции</h2><div class="sub" id="ops-sub">Купил, продал, оплатил — в одном месте</div></div>
    </div>
    <div id="ops-shift" class="ops-shift"></div>
    <div class="ops-balance">
        <div class="cell"><div class="label">Склад</div><div class="value stock" id="ops-stock">0</div></div>
        <div class="cell"><div class="label">Продажа</div><div class="value income" id="ops-sale">0</div></div>
        <div class="cell"><div class="label">Итог кассы</div><div class="value total" id="ops-total">0</div></div>
    </div>
    <div class="ops-hint">Склад — по закупке · Продажа — с учётом скидок · Итог — продажа + склад по продажной цене</div>
    <div class="ops-balance ops-money">
        <div class="cell"><div class="label">Касса</div><div class="value" id="ops-cash-val">0</div></div>
        <div class="cell"><div class="label">Карта</div><div class="value" id="ops-card-val">0</div></div>
        <div class="cell"><div class="label">Сейф</div><div class="value" id="ops-safe-val">0</div></div>
    </div>
    <div class="ops-balance ops-money ops-money2">
        <div class="cell" id="ops-sup-cell" style="cursor:pointer;"><div class="label">Поставщики</div><div class="value" id="ops-sup-val">0</div></div>
        <div class="cell"><div class="label">Прибыль за месяц</div><div class="value" id="ops-profit-val">0</div></div>
    </div>
    <div class="ops-quick">
        <button type="button" data-op="buy"><span class="ico">📦</span><span>Купил</span></button>
        <button type="button" data-op="sell"><span class="ico">💰</span><span>Продал</span></button>
        <button type="button" data-op="pay"><span class="ico">💸</span><span>Оплатил</span></button>
        <button type="button" data-op="receive"><span class="ico">💵</span><span>Получил</span></button>
        <button type="button" data-op="writeoff"><span class="ico">📤</span><span>Списал</span></button>
        <button type="button" data-op="incassation"><span class="ico">🏦</span><span>Инкассация</span></button>
        <button type="button" id="ops-transfer"><span class="ico">🔄</span><span>Перевод</span></button>
    </div>
    <button type="button" class="ops-cash" id="ops-cash">🧾 Новая продажа · касса</button>
    <button type="button" class="ops-receipts" id="ops-catalog">📚 Справочник товаров</button>
    <button type="button" class="ops-receipts" id="ops-receipts">История чеков</button>
    <button type="button" class="ops-receipts" id="ops-shifts">История смен</button>
    <button type="button" class="ops-receipts" id="ops-tabs">Открытые столы</button>
    <div class="ops-feed-title">Последние операции</div>
    <div id="ops-feed"></div>
</div>`;
        document.body.appendChild(view);

        view.querySelector('#ops-back').addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (typeof window.switchView === 'function') window.switchView('home');
        });
        view.querySelectorAll('[data-op]').forEach(function (btn) {
            btn.onclick = function () {
                const op = btn.getAttribute('data-op');
                // «Купил» открывает склад материалов во всех режимах
                if (op === 'buy') { openMaterialsWarehouse(); return; }
                openForm(op);
            };
        });
        view.querySelector('#ops-cash').onclick = openCash;
        view.querySelector('#ops-catalog').onclick = openCatalog;
        view.querySelector('#ops-transfer').onclick = openTransferDialog;
        view.querySelector('#ops-shifts').onclick = openShifts;
        view.querySelector('#ops-receipts').onclick = openReceipts;
        view.querySelector('#ops-tabs').onclick = openTabs;
        return view;
    }

    function addMenuButton() {
        const menu = document.querySelector('.radial-menu');
        if (!menu || menu.querySelector('[data-id="operations"]')) return;

        const btn = document.createElement('button');
        btn.className = 'radial-btn';
        btn.dataset.id = 'operations';
        btn.type = 'button';
        btn.innerHTML = '<span class="icon"><svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#00c2ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2z"></path><line x1="9" y1="7" x2="15" y2="7"></line><line x1="9" y1="11" x2="15" y2="11"></line><line x1="9" y1="15" x2="13" y2="15"></line></svg></span><span class="text">Операции</span>';
        btn.onclick = function () { switchView('operations'); };

        const mic = document.getElementById('floating-mic');
        if (mic && mic.parentNode === menu) menu.insertBefore(btn, mic);
        else menu.appendChild(btn);
    }

    function openTypePicker() {
        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = `
<div class="ops-sheet">
    <div class="ops-sheet-head"><h3>Что сделал?</h3><button type="button" class="ops-close">✕</button></div>
    <div class="ops-type-list">
        ${Object.keys(TYPES).filter(function (k) {
            return !(k === 'sell' && getMode() !== 'foreman');
        }).map(function (k) {
            return '<button type="button" data-type="' + k + '">' + esc(TYPES[k].icon + ' ' + TYPES[k].title) + '</button>';
        }).join('')}
    </div>
</div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelectorAll('[data-type]').forEach(function (btn) {
            btn.onclick = function () {
                const type = btn.getAttribute('data-type');
                overlay.remove();
                openForm(type);
            };
        });
    }

    function inputHtml(f) {
        if (f.type === 'select') {
            return '<div class="ops-field"><label>' + esc(f.label) + '</label><select id="' + f.id + '">' +
                (f.options || []).map(function (o) {
                    return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>';
                }).join('') + '</select></div>';
        }
        const step = f.type === 'number' ? ' step="any" inputmode="decimal"' : '';
        const listAttr = '';
        return '<div class="ops-field"><label>' + esc(f.label) + '</label>' +
            '<input id="' + f.id + '" type="' + f.type + '" placeholder="' + esc(f.placeholder || '') + '"' + step + listAttr + '></div>';
    }

    function getCatalog() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('price_materials'))) || [];
            const list = Array.isArray(raw) ? raw : [];
            return list.map(function (m) {
                return {
                    id: m.id || ('pm_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
                    name: m.name || '',
                    unit: m.unit || 'шт.',
                    category: m.category || '',
                    buyPrice: Number(m.price) || 0,
                    salePrice: Number(m.salePrice) || 0,
                    barcode: String(m.barcode || '').trim(),
                    age18: !!m.age18
                };
            });
        } catch (e) { return []; }
    }

    function saveCatalog(list) {
        const raw = (list || []).map(function (i) {
            return {
                id: i.id || ('pm_' + Date.now()),
                name: String(i.name || '').trim(),
                unit: i.unit || 'шт.',
                category: i.category || '',
                price: Number(i.buyPrice) || 0,
                salePrice: Number(i.salePrice) || 0,
                barcode: String(i.barcode || '').trim(),
                age18: !!i.age18
            };
        }).filter(function (i) { return i.name; });
        try { localStorage.setItem(getStorageKey('price_materials'), JSON.stringify(raw)); } catch (e) {}
        try { if (typeof priceMaterials !== 'undefined') priceMaterials = raw; } catch (e) {}
        try { if (typeof renderPriceMaterials === 'function') renderPriceMaterials(); } catch (e) {}
        renderCatalog();
    }

    function catalogFind(name) {
        const n = String(name || '').trim().toLowerCase();
        if (!n) return null;
        return getCatalog().find(function (i) {
            return String(i.name || '').trim().toLowerCase() === n;
        }) || null;
    }

    function upsertCatalog(data) {
        const name = String(data.name || '').trim();
        if (!name) return null;
        const list = getCatalog();
        let item = list.find(function (i) {
            return String(i.name || '').trim().toLowerCase() === name.toLowerCase();
        });
        if (!item) {
            item = {
                id: 'cat_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                name: name, unit: '', category: '', buyPrice: 0, salePrice: 0, barcode: '', age18: false
            };
            list.push(item);
        }
        item.name = name;
        if (data.unit != null) item.unit = String(data.unit || '');
        if (data.category != null) item.category = String(data.category || '');
        if (data.buyPrice != null) item.buyPrice = Number(data.buyPrice) || 0;
        if (data.salePrice != null) item.salePrice = Number(data.salePrice) || 0;
        if (data.barcode != null) item.barcode = String(data.barcode || '').trim();
        if (data.age18 != null) item.age18 = !!data.age18;
        saveCatalog(list);
        return item;
    }

    function openCatalog() {
        ensureCatalogScreen();
        switchView('catalog');
        setTimeout(function () { renderCatalog(); }, 0);
    }

    function ensureCatalogScreen() {
        let view = document.getElementById('view-catalog');
        if (view) return view;
        view = document.createElement('div');
        view.id = 'view-catalog';
        view.className = 'hidden';
        view.innerHTML = `
<div class="ops-wrap">
    <div class="ops-head">
        <button type="button" class="ops-back" id="cat-back">← Назад</button>
        <div><h2>Справочник товаров</h2><div class="sub">Название, закупочная и продажная цена</div></div>
    </div>
    <div class="ops-field"><label>Поиск</label><input id="cat-search" type="search" placeholder="Название товара"></div>
    <button type="button" class="ops-cash" id="cat-add">＋ Добавить товар</button>
    <div id="cat-list" class="ops-catalog"></div>
</div>`;
        document.body.appendChild(view);
        view.querySelector('#cat-back').onclick = function () { switchView('operations'); };
        view.querySelector('#cat-search').oninput = function (e) { renderCatalog(e.target.value); };
        view.querySelector('#cat-add').onclick = function () { openCatalogForm(null); };
        return view;
    }

    function renderCatalog(query) {
        const box = document.getElementById('cat-list');
        if (!box) return;
        const q = String(query || '').trim().toLowerCase();
        let list = getCatalog().slice().sort(function (a, b) {
            return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
        });
        if (q) {
            list = list.filter(function (i) {
                return String(i.name || '').toLowerCase().indexOf(q) !== -1 ||
                    String(i.category || '').toLowerCase().indexOf(q) !== -1;
            });
        }
        if (!list.length) {
            box.innerHTML = '<div class="cash-empty">Товаров нет. Нажмите «Добавить товар».</div>';
            return;
        }
        box.innerHTML = list.map(function (i) {
            return '<div class="ops-catalog-row" data-id="' + esc(i.id) + '">' +
                '<div class="nm"><b>' + esc(i.name) + (i.age18 ? ' <span style="color:#ff6b6b;font-weight:700;">18+</span>' : '') + '</b><span>' + esc(i.unit || '') +
                (i.category ? ' · ' + esc(i.category) : '') + '</span></div>' +
                '<div class="prices"><span>Закупка: ' + money(i.buyPrice) + '</span>' +
                '<span>Продажа: ' + money(i.salePrice) + '</span></div>' +
                '<button type="button" class="edit" data-edit="' + esc(i.id) + '">✎</button>' +
                '</div>';
        }).join('');
        box.querySelectorAll('[data-edit]').forEach(function (btn) {
            btn.onclick = function () {
                const id = btn.getAttribute('data-edit');
                const item = getCatalog().find(function (x) { return String(x.id) === String(id); });
                if (item) openCatalogForm(item);
            };
        });
    }

    function loadSuppliers() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('suppliers')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    function saveSuppliers(list) {
        try { localStorage.setItem(getStorageKey('suppliers'), JSON.stringify(list || [])); } catch (e) {}
    }
    function loadSupplierOps() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('supplier_ops')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    function saveSupplierOps(list) {
        try { localStorage.setItem(getStorageKey('supplier_ops'), JSON.stringify(list || [])); } catch (e) {}
    }
    function addSupplierOp(type, supplierId, amount, note, financeId) {
        const list = loadSupplierOps();
        list.push({
            id: 'so_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            ts: new Date().toISOString(),
            supplierId: String(supplierId),
            type: type,
            amount: Number(amount) || 0,
            note: note || '',
            financeId: financeId || null
        });
        saveSupplierOps(list);
    }
    function addSupplier(name) {
        const n = String(name || '').trim();
        if (!n) return null;
        const list = loadSuppliers();
        let sup = list.find(function (x) { return String(x.name || '').toLowerCase() === n.toLowerCase(); });
        if (!sup) {
            sup = { id: 'sup_' + Date.now(), name: n, phone: '' };
            list.push(sup);
            saveSuppliers(list);
        }
        return sup;
    }
    function supplierDebts() {
        const out = {};
        loadSupplierOps().forEach(function (o) {
            const id = String(o.supplierId);
            const sign = o.type === 'debt' ? 1 : -1;
            out[id] = (out[id] || 0) + sign * (Number(o.amount) || 0);
        });
        return out;
    }
    function fillSupplierSelect(sel) {
        if (!sel) return;
        const list = loadSuppliers().slice().sort(function (a, b) {
            return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
        });
        sel.innerHTML = '<option value="">— не выбран —</option>' +
            list.map(function (x) {
                return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>';
            }).join('') +
            '<option value="__new__">＋ Новый поставщик</option>';
    }

    function categoryList() {
        const out = {};
        getCatalog().forEach(function (i) {
            const c = String(i.category || '').trim();
            if (c) out[c] = 1;
        });
        try {
            if (window.WhCore) WhCore.getItems().forEach(function (i) {
                const c = String((i && i.category) || '').trim();
                if (c) out[c] = 1;
            });
        } catch (e) {}
        return Object.keys(out).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
    }

    function productNameList() {
        const names = {};
        getCatalog().forEach(function (i) {
            const n = String(i.name || '').trim();
            if (n) names[n] = 1;
        });
        try {
            if (window.WhCore) WhCore.getItems().forEach(function (i) {
                const n = String((i && i.name) || '').trim();
                if (n) names[n] = 1;
            });
        } catch (e) {}
        return Object.keys(names).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
    }

    // Поле со стрелкой: список открывается только по нажатию на стрелку,
    // при наборе текста ничего не выскакивает.
    function attachPicker(input, listFn, onPick) {
        if (!input || input.dataset.pickerBound === '1') return;
        input.dataset.pickerBound = '1';
        input.removeAttribute('list');
        input.autocomplete = 'off';
        input.style.paddingRight = '50px';

        const box = input.parentNode;
        if (!box) return;
        box.style.position = 'relative';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '▾';
        btn.setAttribute('aria-label', 'Показать список');
        btn.style.cssText = 'position:absolute;right:4px;bottom:3px;width:44px;height:44px;border:none;' +
            'background:transparent;color:#b8c3cb;font-size:20px;cursor:pointer;';
        box.appendChild(btn);

        const menu = document.createElement('div');
        menu.className = 'alv-cat-menu';
        menu.style.cssText = 'display:none;position:absolute;left:0;right:0;top:100%;margin-top:4px;' +
            'background:#151515;border:1px solid #2e4a5a;border-radius:10px;max-height:180px;overflow:auto;z-index:30;';
        box.appendChild(menu);

        btn.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (menu.style.display === 'block') { menu.style.display = 'none'; return; }

            const list = listFn();
            menu.innerHTML = list.length
                ? list.map(function (c) {
                    const safe = esc(c);
                    return '<div data-val="' + safe + '" style="padding:11px 12px;font-size:13px;' +
                        'color:#dfe8ee;cursor:pointer;border-bottom:1px solid #1e262c;">' + safe + '</div>';
                }).join('')
                : '<div style="padding:11px 12px;font-size:12px;color:#7d8a94;">' +
                  'Список пуст — введите вручную</div>';
            menu.style.display = 'block';
            menu.querySelectorAll('[data-val]').forEach(function (el) {
                el.onclick = function () {
                    const v = el.getAttribute('data-val');
                    input.value = v;
                    menu.style.display = 'none';
                    if (onPick) onPick(v);
                };
            });
        };

        if (!window.__alvOpsCatBound) {
            window.__alvOpsCatBound = true;
            document.addEventListener('click', function (e) {
                document.querySelectorAll('.alv-cat-menu').forEach(function (m) {
                    if (m.parentNode && !m.parentNode.contains(e.target)) m.style.display = 'none';
                });
            });
        }
    }

    function attachCategoryPicker(input) {
        attachPicker(input, categoryList, null);
    }

    function attachProductPicker(input, onPick) {
        attachPicker(input, productNameList, onPick);
    }

    function syncBarcodeToWarehouse(name, code) {
        const c = String(code || '').trim();
        if (!c || !window.WhCore) return;
        const items = WhCore.getItems();
        const key = String(name || '').trim().toLowerCase();
        const target = items.find(function (i) {
            return !i.archived && String(i.name || '').trim().toLowerCase() === key;
        });
        if (!target) return;
        const busy = items.some(function (i) {
            return String(i.id) !== String(target.id) && String(i.barcode || '').trim() === c;
        });
        if (busy) {
            try { statusDiv.innerText = '⚠️ Этот штрихкод уже привязан к другому товару'; } catch (e) {}
            return;
        }
        target.barcode = c;
        try { localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(items)); } catch (e) {}
        try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
    }

    function syncAge18ToWarehouse(name, age18) {
        if (!window.WhCore) return;
        try {
            const items = WhCore.getItems();
            const key = String(name || '').trim().toLowerCase();
            let changed = false;
            items.forEach(function (i) {
                if (String(i.name || '').trim().toLowerCase() === key && !!i.age18 !== !!age18) {
                    i.age18 = !!age18;
                    changed = true;
                }
            });
            if (changed) {
                localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(items));
                if (typeof renderWarehouse === 'function') { try { renderWarehouse(); } catch (e) {} }
            }
        } catch (e) {}
    }

    function openCatalogForm(item) {
        const isEdit = !!item;
        const data = item || { name: '', unit: 'шт.', category: '', buyPrice: '', salePrice: '' };
        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = `
<div class="ops-sheet">
    <div class="ops-sheet-head"><h3>${isEdit ? 'Товар' : 'Новый товар'}</h3><button type="button" class="ops-close">✕</button></div>
    <div class="ops-field"><label>Название</label><input id="cat-name" type="text" value="${esc(data.name)}"></div>
    <div class="ops-field"><label>Единица</label><input id="cat-unit" type="text" value="${esc(data.unit || '')}"></div>
    <div class="ops-field"><label>Категория</label><input id="cat-category" type="text" value="${esc(data.category || '')}"></div>
    <div class="ops-field"><label>Штрихкод</label>
        <div style="display:flex;gap:8px;align-items:stretch;">
            <input id="cat-barcode" type="text" inputmode="numeric" autocomplete="off" value="${esc(data.barcode || '')}" style="flex:1;min-width:0;">
            <button type="button" id="cat-scan" class="ops-receipts" style="width:auto;margin:0;padding:0 16px;justify-content:center;">📷</button>
        </div>
    </div>
    <div class="ops-field"><label>Закупочная цена</label><input id="cat-buy" type="number" step="any" inputmode="decimal" value="${data.buyPrice || ''}"></div>
    <div class="ops-field"><label>Продажная цена</label><input id="cat-sale" type="number" step="any" inputmode="decimal" value="${data.salePrice || ''}"></div>
    <div class="ops-field" style="display:flex;align-items:center;gap:10px;">
        <input id="cat-age18" type="checkbox" style="width:22px;height:22px;margin:0;" ${data.age18 ? 'checked' : ''}>
        <label for="cat-age18" style="margin:0;">18+ — печатать отметку в чеке</label>
    </div>
    <button type="button" class="ops-save" id="cat-save">Сохранить</button>
</div>`;
        document.body.appendChild(overlay);
        attachCategoryPicker(overlay.querySelector('#cat-category'));

        const barcodeInput = overlay.querySelector('#cat-barcode');
        const prevScan = window.onBarcodeScanned;
        const restoreScan = function () {
            if (window.onBarcodeScanned !== prevScan) window.onBarcodeScanned = prevScan;
        };
        overlay.querySelector('#cat-scan').onclick = function () {
            try {
                if (!(window.AndroidApp && window.AndroidApp.scanBarcode)) {
                    try { statusDiv.innerText = 'Сканер недоступен'; } catch (e) {}
                    return;
                }
                window.onBarcodeScanned = function (code) {
                    if (barcodeInput) barcodeInput.value = String(code || '').trim();
                    window.onBarcodeScanned = prevScan;
                };
                window.AndroidApp.scanBarcode();
            } catch (e) {}
        };

        overlay.querySelector('.ops-close').onclick = function () { restoreScan(); overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) { restoreScan(); overlay.remove(); } };
        overlay.querySelector('#cat-save').onclick = async function () {
            if (!(await requireOwner())) return;
            const name = val('cat-name');
            if (!name) {
                try { statusDiv.innerText = '⚠️ Укажите название товара'; } catch (e) {}
                return;
            }
            const list = getCatalog();
            let target = null;
            if (isEdit) {
                target = list.find(function (x) { return String(x.id) === String(item.id); }) || null;
            }
            if (!target) {
                target = list.find(function (x) {
                    return String(x.name || '').trim().toLowerCase() === name.toLowerCase();
                }) || null;
            }
            if (!target) {
                target = { id: 'cat_' + Date.now() + '_' + Math.floor(Math.random() * 1000) };
                list.push(target);
            }
            target.name = name;
            target.unit = val('cat-unit') || 'шт.';
            target.category = val('cat-category') || '';
            target.buyPrice = num('cat-buy');
            target.salePrice = num('cat-sale');
            target.barcode = val('cat-barcode');
            const ageBox = overlay.querySelector('#cat-age18');
            target.age18 = !!(ageBox && ageBox.checked);
            saveCatalog(list);
            syncBarcodeToWarehouse(name, target.barcode);
            syncAge18ToWarehouse(name, target.age18);
            restoreScan();
            overlay.remove();
        };
        setTimeout(function () {
            const f = overlay.querySelector('#cat-name');
            if (f) { try { f.focus(); } catch (e) {} }
        }, 100);
    }

    // Переход на экран «Склад материалов» с кнопки «Купил»
    function openMaterialsWarehouse() {
        if (typeof window.switchView === 'function') {
            window.switchView('warehouse');
        }
    }

    function openForm(type) {
        const cfg = TYPES[type];
        if (!cfg) return;
        if (type === 'incassation' && getMode() === 'foreman') return;
        if (type === 'sell' && getMode() !== 'foreman') {
            try { statusDiv.innerText = 'Продажа в Торговле и Баре — через кассу'; } catch (e) {}
            window.alvAlert('В Торговле и Баре продажа проводится через кассу: чек, скидки, сдача и возврат.',
                { title: 'Касса', danger: true });
            return;
        }
        activeType = type;

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = `
<div class="ops-sheet">
    <div class="ops-sheet-head"><h3>${esc(cfg.icon + ' ' + cfg.title)}</h3><button type="button" class="ops-close">✕</button></div>
    <div id="ops-form-fields">${cfg.fields.map(inputHtml).join('')}</div>
    <div id="ops-profit-preview" class="ops-profit"></div>
    <button type="button" class="ops-save" id="ops-save">Сохранить</button>
</div>`;
        document.body.appendChild(overlay);
        attachCategoryPicker(overlay.querySelector('#op-category'));

        const supSel = overlay.querySelector('#op-supplier');
        if (supSel) {
            fillSupplierSelect(supSel);
            supSel.onchange = async function () {
                if (supSel.value !== '__new__') return;
                const name = await window.alvPrompt('Название поставщика', '', { title: 'Новый поставщик' });
                if (!name || !String(name).trim()) { supSel.value = ''; return; }
                const sup = addSupplier(name);
                fillSupplierSelect(supSel);
                if (sup) supSel.value = sup.id;
            };
        }
        if (cfg.fields.some(function (f) { return f.id === 'op-name'; })) {
            const nameInput = overlay.querySelector('#op-name');
            const fillFromCatalog = function () {
                const name = nameInput.value;
                let item = catalogFind(name);
                if (!item && window.WhCore) {
                    const w = WhCore.findByName(name) || WhCore.findByName(name, val('op-unit'));
                    if (w) {
                        item = {
                            unit: w.unit, category: w.category,
                            buyPrice: w.buyPrice || w.avgCost || 0,
                            salePrice: w.price || 0
                        };
                    }
                }
                if (!item) return;
                const setVal = function (id, v) {
                    const el = document.getElementById(id);
                    if (el && v !== undefined && v !== null && v !== '') el.value = v;
                };
                setVal('op-unit', item.unit);
                setVal('op-category', item.category);
                setVal('op-buy', item.buyPrice);
                setVal('op-sale', item.salePrice);
                const ev = document.createEvent('Event');
                ev.initEvent('input', true, true);
                overlay.querySelectorAll('#ops-form-fields input').forEach(function (el) { el.dispatchEvent(ev); });
            };
            nameInput.addEventListener('change', fillFromCatalog);
            nameInput.addEventListener('blur', fillFromCatalog);
            attachProductPicker(nameInput, fillFromCatalog);
        }


        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#ops-save').onclick = function () {
            saveOperation(overlay, cfg);
        };

        if (type === 'buy') {
            const updateProfit = function () {
                const box = document.getElementById('ops-profit-preview');
                if (!box) return;
                const qty = num('op-qty');
                const buy = num('op-buy');
                const sale = num('op-sale');
                if (!(qty > 0) || !(buy > 0) || !(sale > 0)) {
                    box.classList.remove('show');
                    return;
                }
                const cost = qty * buy;
                const revenue = qty * sale;
                const profit = revenue - cost;
                box.classList.add('show');
                box.innerHTML =
                    '<div class="cell"><div class="lbl">Закупка</div><div class="val buy">' + money(cost) + '</div></div>' +
                    '<div class="cell"><div class="lbl">Продажа</div><div class="val sell">' + money(revenue) + '</div></div>' +
                    '<div class="cell"><div class="lbl">Прибыль</div><div class="val profit' + (profit < 0 ? ' bad' : '') + '">' +
                    money(profit) + '</div></div>';
            };
            overlay.querySelectorAll('#ops-form-fields input').forEach(function (el) {
                el.addEventListener('input', updateProfit);
            });
        }

        const first = overlay.querySelector('input');
        if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 120);
    }

    function val(id) {
        const el = document.getElementById(id);
        return el ? String(el.value || '').trim() : '';
    }

    function num(id) {
        const v = parseFloat(val(id).replace(',', '.'));
        return isFinite(v) ? v : 0;
    }

    function currentCashier() {
        const sh = activeShift();
        return sh && sh.cashier ? sh.cashier : '';
    }

    async function requireShift() {
        // Смена нужна только в Торговле и Баре; в режиме «Прораб» её нет
        if (getMode() === 'foreman') return true;
        if (activeShift()) return true;
        await window.alvAlert('Сначала откройте смену. Без смены операции недоступны.', {
            title: 'Смена не открыта', danger: true
        });
        return false;
    }

    function addFinanceRecord(type, category, amount, comment, bucket, account, capital) {
        const rec = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            type: type,
            category: category,
            comment: comment || '',
            amount: amount,
            date: new Date().toISOString(),
            bucket: bucket || 'work',
            account: account || null,
            capital: !!capital,
            objectId: (typeof currentObject !== 'undefined' && currentObject) ? currentObject : null,
            source: 'operations',
            estimateId: null
        };
        financeData.push(rec);
        persistFin();
        return rec;
    }

    function stampFinanceComment(financeId, who) {
        if (!financeId || !who) return;
        const rec = financeData.find(function (r) { return String(r.id) === String(financeId); });
        if (rec && String(rec.comment || '').indexOf(who) === -1) {
            rec.comment = (rec.comment ? rec.comment + ' · ' : '') + who;
            persistFin();
        }
    }

    function setFinanceAccount(financeId, account) {
        if (!financeId || !account) return;
        const rec = financeData.find(function (r) { return String(r.id) === String(financeId); });
        if (rec) { rec.account = account; persistFin(); }
    }

    function loadStaff() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('staff')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    function saveStaff(list) {
        try { localStorage.setItem(getStorageKey('staff'), JSON.stringify(list || [])); } catch (e) {}
    }
    function ownerName() {
        try { return String(localStorage.getItem(getStorageKey('owner_name')) || '').trim(); } catch (e) { return ''; }
    }
    function saveOwnerName(name) {
        try { localStorage.setItem(getStorageKey('owner_name'), String(name || '').trim()); } catch (e) {}
    }

    function ownerHash() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('owner_pin')));
            return (raw && raw.hash) ? String(raw.hash) : '';
        } catch (e) { return ''; }
    }
    function saveOwnerHash(h) {
        try { localStorage.setItem(getStorageKey('owner_pin'), JSON.stringify({ hash: String(h || '') })); } catch (e) {}
    }
    async function requireOwner() {
        if (getMode() === 'foreman') return true;
        const h = ownerHash();
        if (!h) return true;
        const pin = await window.alvPrompt('Введите PIN владельца', '', { title: 'Подтверждение' });
        if (pin === null) return false;
        if (pinHash(pin) !== h) {
            await window.alvAlert('Неверный PIN владельца. Доступ запрещён.', { title: 'Ошибка', danger: true });
            return false;
        }
        return true;
    }

    function pinHash(pin) {
        const str = 'alv|' + String(pin || '');
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
    }

    function loadTransfers() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('safe_transfers')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    function saveTransfers(list) {
        try { localStorage.setItem(getStorageKey('safe_transfers'), JSON.stringify(list || [])); } catch (e) {}
    }

    function safeBalance() {
        let b = 0;
        (typeof financeData !== 'undefined' ? financeData : []).forEach(function (r) {
            if (!r || r.voided || r.account !== 'safe') return;
            b += (r.type === 'income' ? 1 : -1) * (Number(r.amount) || 0);
        });
        loadTransfers().forEach(function (t) {
            b += (t.dir === 'in' ? 1 : -1) * (Number(t.amount) || 0);
        });
        return Math.round(b * 100) / 100;
    }

    function refreshAll() {
        try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}
        try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
        try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}
        renderOperations();
    }

    async function saveOperation(overlay, cfg) {
        const type = activeType;
        if (!(await requireShift())) return;
        const who = currentCashier();
        const stamp = who ? ' · смена: ' + who : '';
        try {
            if (!window.WhCore) throw new Error('Модуль склада не загружен');

            if (type === 'buy') {
                const name = val('op-name');
                const qty = num('op-qty');
                const unit = val('op-unit') || 'шт.';
                const category = val('op-category') || 'Без категории';
                const buy = num('op-buy');
                const sale = num('op-sale');
                const payMethod = val('op-pay') || 'cash';
                const supplierId = val('op-supplier');
                if (!name || !(qty > 0)) throw new Error('Укажите товар и количество');
                if (payMethod === 'debt' && !supplierId) throw new Error('Выберите поставщика для долга');

                let item = WhCore.findByName(name, unit) || WhCore.findByName(name);
                if (!item) {
                    item = WhCore.createItem({ name: name, unit: unit, category: category, price: sale || 0 });
                }
                if (sale > 0) WhCore.updateItemMeta(item.id, { price: sale });
                upsertCatalog({ name: name, unit: unit, category: category, buyPrice: buy, salePrice: sale || item.price || 0 });
                const buyOp = WhCore.post({ itemId: item.id, type: 'in', qty: qty, unitCost: buy, paid: payMethod !== 'debt', source: 'operations', note: 'Операции' + stamp });
                if (buyOp && buyOp.financeId) {
                    setFinanceAccount(buyOp.financeId, payMethod);
                    stampFinanceComment(buyOp.financeId, who);
                }

                const catRow = catalogFind(name);
                if (catRow && catRow.barcode) syncBarcodeToWarehouse(name, catRow.barcode);

                if (payMethod === 'debt' && supplierId && buy > 0) {
                    addSupplierOp('debt', supplierId, qty * buy, 'Закупка: ' + name);
                    renderSupplierBlock();
                }

                // Наличные и карта уменьшают кассу смены, «в долг» и «сейф» — нет.
                if (payMethod !== 'debt' && payMethod !== 'safe' && buy > 0) {
                    recordShiftMovement('expense', payMethod, qty * buy);
                    renderShiftBlock();
                }

            } else if (type === 'sell') {
                const name = val('op-name');
                const qty = num('op-qty');
                const unit = val('op-unit') || '';
                const sale = num('op-sale');
                const sellMethod = val('op-method') || 'cash';
                if (!name || !(qty > 0) || !(sale > 0)) throw new Error('Укажите товар, количество и цену');
                const item = WhCore.findByName(name, unit) || WhCore.findByName(name);
                if (!item) throw new Error('Товар не найден на складе');
                const sellOp = WhCore.post({ itemId: item.id, type: 'sale', qty: qty, salePrice: sale, source: 'operations', note: 'Операции' + stamp });
                if (sellOp && sellOp.financeId) {
                    setFinanceAccount(sellOp.financeId, sellMethod);
                    stampFinanceComment(sellOp.financeId, who);
                }
                recordShiftMovement('income', sellMethod, qty * sale);
                renderShiftBlock();

            } else if (type === 'pay' || type === 'receive' || type === 'salary') {
                let category = val('op-category') || (type === 'salary' ? 'Зарплата' : 'Прочее');
                const amount = num('op-amount');
                let method = val('op-method') || 'cash';
                let comment = val('op-comment');
                let bucket = 'work';
                if (!(amount > 0)) throw new Error('Укажите сумму');

                const supPay = val('op-supplier');
                if (type === 'pay' && /поставщ/i.test(category) && !supPay) {
                    throw new Error('Выберите поставщика');
                }
                if (type === 'pay' && supPay) {
                    const sup = loadSuppliers().find(function (x) { return String(x.id) === String(supPay); });
                    category = 'Оплата поставщику';
                    bucket = 'materials';
                    comment = (sup ? sup.name : 'Поставщик') + (comment ? ' · ' + comment : '');
                }

                const isIncass = type === 'pay' && /инкассац/i.test(category);
                if (isIncass) {
                    method = 'cash';
                    const to = val('op-inc-to') || 'bank';
                    const by = val('op-inc-by') || 'staff';
                    const toLabel = to === 'safe' ? 'в сейф' : (to === 'owner' ? 'владельцу' : 'в банк');
                    const byLabel = by === 'owner' ? 'владелец' : 'сотрудник';
                    comment = (comment ? comment + ' · ' : '') + 'Инкассация ' + toLabel + ' · провёл: ' + byLabel;
                    if (to === 'safe' && amount > 0) {
                        const list = loadTransfers();
                        list.push({
                            id: 'tr_' + Date.now(),
                            ts: new Date().toISOString(),
                            dir: 'in',
                            amount: amount,
                            note: 'Инкассация',
                            cashier: currentCashier()
                        });
                        saveTransfers(list);
                    }
                }

                const isCapitalCat = isIncass || /внесение владельца|изъятие владельца/i.test(category);
                const finRec = addFinanceRecord(type === 'receive' ? 'income' : 'expense', category, amount, comment + stamp, bucket, method, isCapitalCat);
                if (method !== 'safe') {
                    recordShiftMovement(type === 'receive' ? 'income' : 'expense', method, amount);
                }

                if (type === 'pay' && supPay) {
                    addSupplierOp('payment', supPay, amount, comment || 'Оплата поставщику', finRec && finRec.id);
                }
                renderSupplierBlock();
                renderShiftBlock();

            } else if (type === 'capital' || type === 'withdraw') {
                const amount = num('op-amount');
                const method = val('op-method') || 'safe';
                const comment = val('op-comment');
                if (!(amount > 0)) throw new Error('Укажите сумму');
                const isIn = type === 'capital';
                addFinanceRecord(
                    isIn ? 'income' : 'expense',
                    isIn ? 'Внесение владельца' : 'Изъятие владельца',
                    amount, comment + stamp, 'capital', method, true
                );
                if (method !== 'safe') {
                    recordShiftMovement(isIn ? 'income' : 'expense', method, amount);
                    renderShiftBlock();
                }
                renderCashBlock();
                renderSafeBlock();
                renderProfitBlock();

            } else if (type === 'incassation') {
                const amount = num('op-amount');
                if (!(amount > 0)) throw new Error('Укажите сумму');

                const to = val('op-inc-to') || 'bank';
                const by = val('op-inc-by') || 'staff';
                const accept = val('op-inc-accept');
                const bag = val('op-inc-bag');
                const note = val('op-comment');
                const owner = ownerName();

                const whoLabel = by === 'owner'
                    ? ('владелец' + (owner ? ' ' + owner : ''))
                    : ('смена' + (who ? ' ' + who : ''));

                const toLabel = to === 'safe' ? 'в сейф' : (to === 'owner' ? 'владельцу' : 'в банк');
                let full = 'Инкассация ' + toLabel + ' · сдал: ' + whoLabel;
                if (accept) full += ' · принял: ' + accept;
                if (bag) full += ' · ' + (/^№/.test(bag) ? bag : '№-' + bag);
                if (note) full += ' · ' + note;

                if (to === 'safe') {
                    const list = loadTransfers();
                    list.push({
                        id: 'tr_' + Date.now(),
                        ts: new Date().toISOString(),
                        dir: 'in',
                        amount: amount,
                        note: 'Инкассация',
                        cashier: who
                    });
                    saveTransfers(list);
                }

                addFinanceRecord('expense', 'Инкассация', amount, full, 'work', 'cash', true);
                recordShiftMovement('expense', 'cash', amount);
                renderShiftBlock();
                renderCashBlock();
                renderSafeBlock();
                renderProfitBlock();

            } else if (type === 'writeoff') {
                const name = val('op-name');
                const qty = num('op-qty');
                const unit = val('op-unit') || '';
                const comment = val('op-comment');
                if (!name || !(qty > 0)) throw new Error('Укажите товар и количество');
                const item = WhCore.findByName(name, unit) || WhCore.findByName(name);
                if (!item) throw new Error('Товар не найден на складе');
                WhCore.post({ itemId: item.id, type: 'out', qty: qty, source: 'operations', note: (comment || 'Списание') + stamp });
            }

            overlay.remove();
            refreshAll();
            try { statusDiv.innerText = '✅ Операция сохранена'; speak('Сохранено'); } catch (e) {}
        } catch (e) {
            try { statusDiv.innerText = '⚠️ ' + e.message; speak('Ошибка'); } catch (e2) {}
        }
    }

    const feedOpen = {};

    function renderFeed() {
        const box = document.getElementById('ops-feed');
        if (!box) return;

        const rows = [];
        const linkedFin = {};

        getFin().forEach(function (f) {
            if (!f || f.voided) return;
            if (f.opId) { linkedFin[String(f.opId)] = f; return; }
            const rm = String(f.comment || '').match(/Чек\s+(retail_[A-Za-z0-9_]+)/);
            rows.push({
                kind: 'finance',
                receiptId: rm ? rm[1] : '',
                date: f.date || f.ts || 0,
                title: f.category || (f.type === 'income' ? 'Доход' : 'Расход'),
                sub: (f.comment || '') + ' · ' + (f.type === 'income' ? 'Получено' : 'Оплачено'),
                amount: Number(f.amount) || 0,
                impact: f.type === 'income' ? (Number(f.amount) || 0) : -(Number(f.amount) || 0),
                color: f.type === 'income' ? '#00ff88' : '#ff6b6b',
                icon: f.type === 'income' ? '💵' : '💸'
            });
        });

        if (window.WhCore) {
            WhCore.getOps().forEach(function (o) {
                if (!o || o.status === 'voided') return;
                if (o.type === 'sale' && /^Чек\s/.test(String(o.note || ''))) return;
                const f = linkedFin[String(o.id)];
                const labels = { in: 'Купил', out: 'Списал', sale: 'Продал', return: 'Возврат', adjust: 'Инвентаризация' };
                let amount = f ? Number(f.amount) || 0 : 0;
                if (!f) amount = Math.abs(Number(o.qty) || 0) * (Number(o.unitCost) || 0);
                const noteStr = String(o.note || '');
                const who = noteStr.indexOf('·') !== -1 ? noteStr.split('·').pop().trim() : '';
                rows.push({
                    kind: 'stock',
                    date: o.ts || 0,
                    title: o.name || 'Товар',
                    sub: (labels[o.type] || o.type) + ' · ' + Math.abs(Number(o.qty) || 0) + ' ' + (o.unit || '') +
                        (who ? ' · ' + who : ''),
                    amount: amount,
                    impact: f ? (f.type === 'income' ? amount : -amount) : 0,
                    color: o.type === 'in' ? '#2ea8ff' : (o.type === 'sale' || o.type === 'return' ? '#00ff88' : '#ffd54a'),
                    icon: o.type === 'in' ? '📦' : (o.type === 'sale' ? '💰' : '📤')
                });
            });
        }

        rows.sort(function (a, b) { return new Date(b.date).getTime() - new Date(a.date).getTime(); });

        if (!rows.length) {
            box.innerHTML = '<div class="ops-empty">Операций пока нет. Начните с «Купил».</div>';
            return;
        }

        const years = [];
        const yIndex = {};
        rows.slice(0, 60).forEach(function (r) {
            const d = new Date(r.date);
            if (isNaN(d)) return;
            const y = d.getFullYear();
            const m = d.getMonth();
            const dk = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            if (!yIndex[y]) { yIndex[y] = { y: y, months: [], mi: {} }; years.push(yIndex[y]); }
            const Y = yIndex[y];
            if (!Y.mi[m]) { Y.mi[m] = { m: m, days: [], di: {} }; Y.months.push(Y.mi[m]); }
            const M = Y.mi[m];
            if (!M.di[dk]) { M.di[dk] = { key: dk, date: d, rows: [] }; M.days.push(M.di[dk]); }
            M.di[dk].rows.push(r);
        });

        if (!Object.keys(feedOpen).length && years.length) {
            const Y0 = years[0];
            const M0 = Y0.months[0];
            feedOpen['y' + Y0.y] = true;
            feedOpen['m' + Y0.y + '-' + M0.m] = true;
            feedOpen['d' + M0.days[0].key] = true;
        }

        const rowHtml = function (r) {
            return '<div class="ops-row"' + (r.receiptId ? ' data-receipt="' + esc(r.receiptId) + '" style="cursor:pointer;"' : '') + '>' +
                '<div class="ico">' + r.icon + '</div>' +
                '<div class="main"><div class="title">' + esc(r.title) + '</div>' +
                '<div class="sub">' + esc(r.sub) + '</div></div>' +
                '<div class="amount" style="color:' + r.color + ';">' +
                (r.impact > 0 ? '+' : (r.impact < 0 ? '−' : '')) +
                money(r.amount) + '</div></div>';
        };

        const monthName = function (y, m) {
            const t = new Date(y, m, 1).toLocaleDateString('ru-RU', { month: 'long' });
            return t.charAt(0).toUpperCase() + t.slice(1);
        };

        box.innerHTML = years.map(function (Y) {
            const yKey = 'y' + Y.y;
            const yOpen = feedOpen[yKey] === true;
            let out = '<button type="button" class="ops-year-head" data-key="' + yKey + '">' +
                '<span>' + Y.y + ' год</span><span class="ops-tri">' + (yOpen ? '▴' : '▾') + '</span></button>';

            if (yOpen) {
                out += Y.months.map(function (M) {
                    const mKey = 'm' + Y.y + '-' + M.m;
                    const mOpen = feedOpen[mKey] === true;
                    let inner = '<button type="button" class="ops-month-head" data-key="' + mKey + '">' +
                        '<span>' + esc(monthName(Y.y, M.m)) + ' ' + Y.y + '</span>' +
                        '<span class="ops-tri">' + (mOpen ? '▴' : '▾') + '</span></button>';

                    if (mOpen) {
                        inner += M.days.map(function (D) {
                            const dKey = 'd' + D.key;
                            const dOpen = feedOpen[dKey] === true;
                            const daySum = D.rows.reduce(function (sum, r) {
                                return sum + (Number(r.impact) || 0);
                            }, 0);
                            const label = D.date.toLocaleDateString('ru-RU');
                            return '<button type="button" class="ops-day-head" data-key="' + dKey + '">' +
                                '<div class="ops-day-left"><div class="ops-day-date">📅 ' + label + '</div>' +
                                '<div class="ops-day-sub">' + D.rows.length + ' оп.</div></div>' +
                                '<div class="ops-day-right"><b style="color:' + (daySum < 0 ? '#ff6b6b' : '#00ff88') + '">' +
                                money(daySum) + '</b><span class="ops-day-arrow">' + (dOpen ? '▴' : '▾') + '</span></div></button>' +
                                (dOpen ? '<div class="ops-day-body">' + D.rows.map(rowHtml).join('') + '</div>' : '');
                        }).join('');
                    }
                    return inner;
                }).join('');
            }
            return out;
        }).join('');

        box.querySelectorAll('[data-key]').forEach(function (b) {
            b.onclick = function () {
                const k = b.getAttribute('data-key');
                feedOpen[k] = !feedOpen[k];
                renderFeed();
            };
        });
        box.querySelectorAll('[data-receipt]').forEach(function (el) {
            el.onclick = function () { openReceiptDetail(el.getAttribute('data-receipt')); };
        });
    }


    let cashCart = [];
    let cashDiscount = 0;
    let activeTabId = null;
    let currentTable = null;
    let mainCart = [];
    let mainDiscount = 0;
    let cashSavedReceipt = null;

    function copyCart(list) {
        return (list || []).map(function (l) {
            return {
                id: l.id,
                name: l.name,
                unit: l.unit || '',
                qty: Number(l.qty) || 0,
                price: Number(l.price) || 0,
                stock: Number(l.stock) || 0,
                discount: Number(l.discount) || 0
            };
        });
    }

    // Стол — это отдельная касса. Обычный чек откладывается на время
    // работы со столом и возвращается, когда стол закрыт.
    function enterTabMode(tab) {
        dropCashSavedReceipt();
        if (!activeTabId) {
            mainCart = copyCart(cashCart);
            mainDiscount = Number(cashDiscount) || 0;
        }
        cashCart = (tab.items || []).map(function (l) {
            return {
                id: l.id,
                name: l.name,
                unit: l.unit || '',
                qty: Number(l.qty) || 0,
                price: Number(l.price) || 0,
                stock: cashStockOf(l.id),
                discount: Number(l.discount) || 0
            };
        });
        activeTabId = tab.id;
        currentTable = tab.table;
        cashDiscount = Number(tab.discountPercent) || 0;
        updateHoldLabel();
    }

    function exitTabMode(save) {
        dropCashSavedReceipt();
        if (!activeTabId) return;
        if (save !== false) syncActiveTab();
        activeTabId = null;
        currentTable = null;
        cashCart = copyCart(mainCart);
        cashDiscount = Number(mainDiscount) || 0;
        mainCart = [];
        mainDiscount = 0;
        updateHoldLabel();
        renderCashCart();
        setCashStatus('');
    }

    function ensureCashScreen() {
        let view = document.getElementById('view-cash');
        if (view) return view;

        view = document.createElement('div');
        view.id = 'view-cash';
        view.className = 'hidden';
        view.innerHTML = `
<div class="ops-wrap">
    <div class="ops-head">
        <button type="button" class="ops-back" id="cash-back">← Назад</button>
        <div><h2>Касса</h2><div class="sub">Новая продажа · чек</div></div>
    </div>
    <div class="ops-field"><label>Поиск товара</label><input id="cash-search" type="search" placeholder="Название или штрихкод"></div>
    <button type="button" class="ops-receipts" id="cash-scan">📷 Сканировать штрихкод</button>
    <div id="cash-products" class="cash-products"></div>
    <div class="cash-cart-head"><span>Чек</span><span id="cash-count">0 поз.</span></div>
    <div id="cash-cart" class="cash-cart"></div>
    <div class="cash-discount"><span>Скидки: <b id="cash-discount-label">0</b></span><button type="button" id="cash-discount-btn">Изменить</button></div>
    <div class="cash-total"><span>Итого</span><b id="cash-total">0</b></div>
    <div class="cash-pay">
        <button type="button" class="cash" data-pay="cash">Наличными</button>
        <button type="button" class="card" data-pay="card">Картой</button>
    </div>
    <div class="cash-receipt-actions" id="cash-receipt-actions" style="display:none;">
        <button type="button" id="cash-print-receipt">🖨 Печать</button>
        <button type="button" id="cash-save-receipt">📄 PDF</button>
        <button type="button" id="cash-share-receipt">📤 Поделиться</button>
    </div>
    <div class="cash-actions">
        <button type="button" class="ops-receipts cash-hold-btn" id="cash-hold">Отложить на стол №…</button>
        <button type="button" class="ops-receipts cash-tabs-btn" id="cash-tabs" aria-label="Открытые столы">
            <span class="ct-label">Открытые столы</span>
            <span class="ct-count" id="cash-tabs-count">0</span>
        </button>
    </div>
    <div class="cash-status" id="cash-status"></div>
</div>`;
        document.body.appendChild(view);

        view.querySelector('#cash-back').onclick = function () {
            dropCashSavedReceipt();
            setCashStatus('');
            exitTabMode(true);
            switchView('operations');
        };
        view.querySelector('#cash-search').oninput = function (e) { renderCashProducts(e.target.value); };
        view.querySelector('#cash-scan').onclick = scanCashBarcode;
        view.querySelector('#cash-discount-btn').onclick = openLineDiscounts;
        view.querySelectorAll('[data-pay]').forEach(function (btn) {
            btn.onclick = function () {
                const m = btn.getAttribute('data-pay');
                if (m === 'cash') openCashPayment();
                else completeSale(m);
            };
        });
        const cashPrintBtn = view.querySelector('#cash-print-receipt');
        if (cashPrintBtn) cashPrintBtn.onclick = function () {
            if (!cashSavedReceipt) return;
            printReceipt(cashSavedReceipt);
        };
        const cashSaveBtn = view.querySelector('#cash-save-receipt');
        if (cashSaveBtn) cashSaveBtn.onclick = async function () {
            if (!cashSavedReceipt || this.disabled) return;
            this.disabled = true;
            try { await saveReceiptPdf(cashSavedReceipt); }
            finally { this.disabled = false; }
        };
        const cashShareBtn = view.querySelector('#cash-share-receipt');
        if (cashShareBtn) cashShareBtn.onclick = async function () {
            if (!cashSavedReceipt || this.disabled) return;
            this.disabled = true;
            try { await shareReceiptPdf(cashSavedReceipt); }
            finally { this.disabled = false; }
        };
        view.querySelector('#cash-hold').onclick = holdCart;
        const cashTabsBtn = view.querySelector('#cash-tabs');
        if (cashTabsBtn) cashTabsBtn.onclick = openTabs;
        return view;
    }

    function cashAllItems() {
        if (!window.WhCore) return [];
        return WhCore.getItems().filter(function (i) { return i && !i.archived; });
    }

    function cashItems() {
        return cashAllItems().filter(function (i) { return Number(i.qty) > 0; });
    }

    function cashStockOf(id) {
        const item = cashAllItems().find(function (i) { return String(i.id) === String(id); });
        return item ? Number(item.qty) || 0 : 0;
    }

    function cashPrice(item) {
        return Number(item.price) || Number(item.avgCost) || 0;
    }

    function lineBase(l) {
        return (Number(l.qty) || 0) * (Number(l.price) || 0);
    }

    function lineDiscount(l) {
        const d = Math.max(0, Math.min(100, Number(l.discount) || 0));
        return lineBase(l) * d / 100;
    }

    function lineTotal(l) {
        return Math.max(0, lineBase(l) - lineDiscount(l));
    }

    function cashSubtotal() {
        return cashCart.reduce(function (s, l) { return s + lineBase(l); }, 0);
    }

    function cashDiscountAmount() {
        return cashCart.reduce(function (s, l) { return s + lineDiscount(l); }, 0);
    }

    function cashTotal() {
        return Math.max(0, cashSubtotal() - cashDiscountAmount());
    }

    function openLineDiscounts() {
        if (!cashCart.length) { setCashStatus('Чек пуст'); return; }

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Скидки по товарам</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            cashCart.map(function (l, idx) {
                return '<div class="ops-field" style="display:flex;align-items:center;gap:10px;">' +
                    '<div style="flex:1;min-width:0;">' +
                    '<div style="font-size:13px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(l.name) + '</div>' +
                    '<div style="font-size:10px;color:#8a949c;margin-top:2px;">' + l.qty + ' × ' + money(l.price) + '</div></div>' +
                    '<input type="number" id="disc-' + idx + '" min="0" max="100" step="1" inputmode="decimal" ' +
                    'value="' + (Number(l.discount) || 0) + '" style="width:90px;min-height:44px;text-align:center;font-size:16px;">' +
                    '<span style="font-size:12px;color:#8a949c;">%</span></div>';
            }).join('') +
            '<button type="button" class="ops-save" id="disc-save">Сохранить</button></div>';

        document.body.appendChild(overlay);
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#disc-save').onclick = function () {
            cashCart.forEach(function (l, idx) {
                const el = document.getElementById('disc-' + idx);
                let v = el ? parseFloat(String(el.value).replace(',', '.')) : 0;
                v = isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
                l.discount = v;
            });
            dropCashSavedReceipt();
            overlay.remove();
            renderCashCart();
        };
    }

    function updateHoldLabel() {
        const btn = document.getElementById('cash-hold');
        if (btn) {
            btn.textContent = activeTabId
                ? 'Сохранить на стол №' + (currentTable || '')
                : 'Отложить на стол №…';
        }
        const tabsBtn = document.getElementById('cash-tabs');
        const countEl = document.getElementById('cash-tabs-count');
        const openCount = loadTabs().filter(function (t) { return t && t.status === 'open'; }).length;
        if (countEl) countEl.textContent = String(openCount);
        if (tabsBtn) tabsBtn.classList.toggle('has-tables', openCount > 0);
    }

    function ensureDialogStyle() {
        if (document.getElementById('alv-dlg-style')) return;
        const st = document.createElement('style');
        st.id = 'alv-dlg-style';
        st.textContent = `
.alv-dlg-danger{border-color:#7a3030 !important;}
.alv-dlg-danger .alv-dlg-title{color:#ff8a8a;}
.alv-dlg-danger .alv-dlg-ok{background:#ff6b6b;color:#2a0d0d;}
.alv-dlg-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);}
.alv-dlg-card{width:100%;max-width:420px;background:#151515;border:1px solid #2e4a5a;border-radius:16px;padding:18px;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.55);}
.alv-dlg-title{font-size:17px;font-weight:800;color:#fff;margin-bottom:8px;}
.alv-dlg-text{font-size:14px;line-height:1.45;color:#b8c3cb;white-space:pre-line;}
.alv-dlg-input{width:100%;margin-top:12px;padding:14px;border-radius:10px;border:1px solid #2e4a5a;background:#0f1418;color:#fff;font-size:17px;box-sizing:border-box;}
.alv-dlg-actions{display:grid;gap:8px;margin-top:16px;}
.alv-dlg-actions button{min-height:48px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;}
.alv-dlg-ok{border:none;background:#00c2ff;color:#001018;}
.alv-dlg-cancel{border:1px solid #3a3a44;background:#1b1b21;color:#cfd8de;}
`;
        document.head.appendChild(st);
    }

    function alvDialog(opts) {
        return new Promise(function (resolve) {
            ensureDialogStyle();
            const oneBtn = opts.cancel === null;
            const overlay = document.createElement('div');
            overlay.className = 'alv-dlg-overlay';
            overlay.innerHTML = '<div class="alv-dlg-card' + (opts.danger ? ' alv-dlg-danger' : '') + '">' +
                (opts.title ? '<div class="alv-dlg-title">' + esc(opts.title) + '</div>' : '') +
                '<div class="alv-dlg-text">' + esc(opts.message || '') + '</div>' +
                (opts.input ? '<input class="alv-dlg-input" id="alv-dlg-input" autocomplete="off">' : '') +
                '<div class="alv-dlg-actions" style="grid-template-columns:' + (oneBtn ? '1fr' : '1fr 1fr') + ';">' +
                (oneBtn ? '' : '<button type="button" class="alv-dlg-cancel">' + esc(opts.cancel || 'Отмена') + '</button>') +
                '<button type="button" class="alv-dlg-ok">' + esc(opts.ok || 'OK') + '</button>' +
                '</div></div>';
            document.body.appendChild(overlay);

            const inp = overlay.querySelector('#alv-dlg-input');
            if (inp) inp.value = opts.value == null ? '' : String(opts.value);

            const close = function (v) { overlay.remove(); resolve(v); };
            overlay.querySelector('.alv-dlg-ok').onclick = function () { close(opts.input ? (inp ? inp.value : '') : true); };
            const cancelBtn = overlay.querySelector('.alv-dlg-cancel');
            if (cancelBtn) cancelBtn.onclick = function () { close(null); };
            overlay.onclick = function (e) { if (e.target === overlay) close(null); };
            if (inp) setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
        });
    }

    window.alvConfirm = function (message, opts) {
        opts = opts || {};
        return alvDialog({
            title: opts.title || 'Подтвердите',
            message: message,
            ok: opts.ok || 'Да',
            cancel: opts.cancel || 'Отмена'
        }).then(function (v) { return v === true; });
    };

    window.alvPrompt = function (message, value, opts) {
        opts = opts || {};
        return alvDialog({
            title: opts.title || 'Введите значение',
            message: message,
            input: true,
            value: value,
            ok: opts.ok || 'Сохранить',
            cancel: opts.cancel || 'Отмена'
        });
    };

    window.alvOwnerCheck = function () { return requireOwner(); };
    window.alvCurrentCashier = function () { try { return currentCashier(); } catch (e) { return ''; } };
    window.alvAddSupplierDebt = function (supplierId, amount, note) {
        try { addSupplierOp('debt', supplierId, amount, note); renderSupplierBlock(); } catch (e) {}
    };
    window.alvRecordShiftMovement = function (kind, method, amount) {
        try { recordShiftMovement(kind, method, amount); renderShiftBlock(); } catch (e) {}
    };
    window.alvRefreshOperations = function () {
        try { renderOperations(); } catch (e) {}
    };
    window.alvRequireShift = function () { return requireShift(); };
    window.alvSupplierDebtTotal = function () {
        try {
            const debts = supplierDebts();
            let total = 0;
            Object.keys(debts).forEach(function (k) { total += Number(debts[k]) || 0; });
            return Math.round(total * 100) / 100;
        } catch (e) { return 0; }
    };
    window.alvOpenSupplierDebts = function () {
        try { ensureStyle(); openSupplierDebts(); } catch (e) {}
    };

    window.alvAlert = function (message, opts) {
        opts = opts || {};
        return alvDialog({ title: opts.title || 'Сообщение', message: message, ok: 'Понятно', cancel: null, danger: !!opts.danger });
    };

    function isCashVisible() {
        const view = document.getElementById('view-cash');
        return !!view && !view.classList.contains('hidden');
    }

    function itemBarcode(item) {
        return String(item.barcode || item.code || item.sku || item.qr || '').trim();
    }

    function findByBarcode(code) {
        const q = String(code || '').trim().toLowerCase();
        if (!q) return null;
        return cashItems().find(function (i) {
            return itemBarcode(i).toLowerCase() === q;
        }) || null;
    }

    function scanCashBarcode() {
        try {
            if (window.AndroidApp && typeof window.AndroidApp.scanBarcode === 'function') {
                const prevScan = window.onBarcodeScanned;
                const prevCancel = window.onBarcodeScanCanceled;
                const restore = function () {
                    window.onBarcodeScanned = prevScan;
                    window.onBarcodeScanCanceled = prevCancel;
                };
                window.onBarcodeScanned = function (code) {
                    restore();
                    const item = findByBarcode(code);
                    if (item) addCashItem(item.id);
                    else setCashStatus('Товар со штрихкодом ' + code + ' не найден');
                };
                window.onBarcodeScanCanceled = function () {
                    restore();
                    if (typeof prevCancel === 'function') prevCancel();
                };
                window.AndroidApp.scanBarcode();
                setCashStatus('Сканируйте штрихкод…');
            } else {
                setCashStatus('Сканер недоступен');
            }
        } catch (e) {
            setCashStatus('Сканер недоступен');
        }
    }

    // Сохраняем обработчик склада и добавляем режим кассы
    (function () {
        const previous = window.onBarcodeScanned;
        window.onBarcodeScanned = function (code) {
            if (isCashVisible()) {
                const item = findByBarcode(code);
                if (item) {
                    addCashItem(item.id);
                    setCashStatus('Добавлено: ' + item.name);
                } else {
                    setCashStatus('Товар со штрихкодом ' + code + ' не найден');
                }
                return;
            }
            if (typeof previous === 'function') previous(code);
        };
    })();

    function setCashStatus(text) {
        const el = document.getElementById('cash-status');
        if (el) el.textContent = text || '';
    }

    function updateCashPayUI() {
        const pay = document.querySelector('#view-cash .cash-pay');
        const actions = document.getElementById('cash-receipt-actions');
        if (pay) pay.style.display = (cashSavedReceipt && !cashCart.length) ? 'none' : '';
        if (actions) actions.style.display = cashSavedReceipt ? 'grid' : 'none';
    }

    function dropCashSavedReceipt() {
        if (!cashSavedReceipt) return false;
        cashSavedReceipt = null;
        updateCashPayUI();
        return true;
    }

    function renderCashProducts(query) {
        const box = document.getElementById('cash-products');
        if (!box) return;
        const q = String(query || '').trim().toLowerCase();
        let list = cashAllItems();
        if (q) list = list.filter(function (i) {
            return String(i.name || '').toLowerCase().indexOf(q) !== -1 ||
                itemBarcode(i).toLowerCase().indexOf(q) !== -1;
        });
        // Сначала товары, которые есть на складе.
        list.sort(function (a, b) {
            return (Number(a.qty) > 0 ? 0 : 1) - (Number(b.qty) > 0 ? 0 : 1);
        });
        list = list.slice(0, 30);

        if (!list.length) {
            box.innerHTML = '<div class="cash-empty">Товары не найдены</div>';
            return;
        }

        const inCartQty = {};
        cashCart.forEach(function (l) {
            const k = String(l.id);
            inCartQty[k] = (inCartQty[k] || 0) + (Number(l.qty) || 0);
        });

        box.innerHTML = list.map(function (i) {
            const qty = Number(i.qty) || 0;
            const taken = inCartQty[String(i.id)] || 0;
            const left = Math.max(0, qty - taken);
            const out = !(qty > 0);
            let stockText = 'нет на складе';
            if (!out) {
                stockText = taken > 0
                    ? 'склад ' + qty + ' → останется ' + left + ' ' + (i.unit || '')
                    : qty + ' ' + (i.unit || '');
            }
            return '<div class="cash-product' + (out ? ' out' : '') + '" data-id="' + i.id + '"' +
                (out ? ' data-out="1"' : '') + '>' +
                '<div class="nm"><div class="name">' + esc(i.name) + '</div>' +
                '<div class="stock">' + stockText + '</div></div>' +
                '<div class="price">' + money(cashPrice(i)) + '</div></div>';
        }).join('');

        box.querySelectorAll('.cash-product').forEach(function (el) {
            el.onclick = function () {
                if (el.getAttribute('data-out') === '1') {
                    const nm = el.querySelector('.name');
                    setCashStatus('⚠️ «' + (nm ? nm.textContent : 'Товар') + '» нет на складе');
                    return;
                }
                addCashItem(el.getAttribute('data-id'));
            };
        });
    }

    function addCashItem(id) {
        const item = cashAllItems().find(function (i) { return String(i.id) === String(id); });
        if (!item) return;
        if (!(Number(item.qty) > 0)) {
            setCashStatus('⚠️ «' + item.name + '» нет на складе');
            return;
        }
        let line = cashCart.find(function (l) { return String(l.id) === String(id); });
        if (!line) {
            line = {
                id: item.id,
                name: item.name,
                unit: item.unit || '',
                qty: 0,
                price: cashPrice(item),
                stock: Number(item.qty) || 0,
                discount: 0
            };
            cashCart.push(line);
        }
        // Остаток мог измениться, пока чек открыт.
        line.stock = Number(item.qty) || 0;
        if (line.qty + 1 > line.stock) {
            setCashStatus('На складе только ' + line.stock + ' ' + line.unit);
            return;
        }
        line.qty += 1;
        dropCashSavedReceipt();
        setCashStatus('');
        renderCashCart();
    }

    function renderCashCart() {
        const box = document.getElementById('cash-cart');
        if (!box) return;

        if (!cashCart.length) {
            box.innerHTML = '<div class="cash-empty">Добавьте товар из списка сверху</div>';
        } else {
            box.innerHTML = cashCart.map(function (l, idx) {
                // остаток на складе мог измениться, пока чек открыт
                l.stock = cashStockOf(l.id);
                const left = Math.max(0, (Number(l.stock) || 0) - (Number(l.qty) || 0));
                const disc = Math.max(0, Math.min(100, Number(l.discount) || 0));
                return '<div class="cash-line">' +
                    '<div class="nm"><div class="t">' + esc(l.name) + '</div>' +
                    '<div class="left">в чеке ' + l.qty + ' · остаток ' + left + ' из ' +
                    (Number(l.stock) || 0) + ' ' + esc(l.unit || '') +
                    (disc > 0 ? ' · скидка ' + disc + '%' : '') + '</div></div>' +
                    '<div class="qty"><button type="button" data-minus="' + idx + '">−</button>' +
                    '<span>' + l.qty + '</span>' +
                    '<button type="button" data-plus="' + idx + '">+</button></div>' +
                    '<div class="sum">' + money(lineTotal(l)) + '</div></div>';
            }).join('');
            box.querySelectorAll('[data-plus]').forEach(function (b) {
                b.onclick = function () { changeCashQty(Number(b.getAttribute('data-plus')), 1); };
            });
            box.querySelectorAll('[data-minus]').forEach(function (b) {
                b.onclick = function () { changeCashQty(Number(b.getAttribute('data-minus')), -1); };
            });
        }

        const count = cashCart.length;
        const total = cashTotal();
        const c = document.getElementById('cash-count');
        if (c) c.textContent = count + ' поз.';
        const d = document.getElementById('cash-discount-label');
        if (d) d.textContent = money(cashDiscountAmount());
        const t = document.getElementById('cash-total');
        if (t) t.textContent = money(total);
        syncActiveTab();
        updateCashPayUI();
        try {
            renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
        } catch (e) {}
    }

    function changeCashQty(idx, delta) {
        const line = cashCart[idx];
        if (!line) return;
        const next = line.qty + delta;
        if (next <= 0) {
            cashCart.splice(idx, 1);
        } else if (next > line.stock) {
            setCashStatus('На складе только ' + line.stock + ' ' + line.unit);
            return;
        } else {
            line.qty = next;
        }
        dropCashSavedReceipt();
        setCashStatus('');
        renderCashCart();
    }

    function openCashPayment() {
        if (!cashCart.length) { setCashStatus('Чек пуст'); return; }
        const total = cashTotal();
        if (!(total > 0)) { setCashStatus('Сумма чека ноль'); return; }

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Оплата наличными</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0 12px;">' +
            '<span style="font-size:15px;color:#b8c3cb;">К оплате</span>' +
            '<b style="font-size:24px;color:#00ff88;">' + money(total) + '</b></div>' +
            '<div class="ops-field"><label>Получено от покупателя</label>' +
            '<input type="number" id="cash-received" inputmode="decimal" step="any" value="' + total + '" style="font-size:20px;font-weight:700;"></div>' +
            '<div id="cash-change" style="font-size:16px;font-weight:700;color:#ffd54a;padding:4px 2px 12px;">Сдача: 0</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">' +
            '<button type="button" class="ops-receipts" data-quick="' + total + '" style="justify-content:center;">Без сдачи</button>' +
            '<button type="button" class="ops-receipts" data-quick="' + (Math.ceil(total / 100) * 100) + '" style="justify-content:center;">' + money(Math.ceil(total / 100) * 100) + '</button>' +
            '</div>' +
            '<button type="button" class="ops-save" id="cash-pay-done">Завершить продажу</button></div>';

        document.body.appendChild(overlay);

        const inp = overlay.querySelector('#cash-received');
        const out = overlay.querySelector('#cash-change');
        const readVal = function () {
            return parseFloat(String(inp.value || '0').replace(',', '.')) || 0;
        };
        const update = function () {
            const v = readVal();
            if (v + 1e-9 < total) {
                out.textContent = 'Недостаточно: не хватает ' + money(total - v);
                out.style.color = '#ff6b6b';
            } else {
                out.textContent = 'Сдача: ' + money(v - total);
                out.style.color = '#ffd54a';
            }
        };
        inp.oninput = update;
        update();

        overlay.querySelectorAll('[data-quick]').forEach(function (b) {
            b.onclick = function () {
                inp.value = b.getAttribute('data-quick');
                update();
            };
        });

        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#cash-pay-done').onclick = function () {
            const v = readVal();
            if (v + 1e-9 < total) { update(); return; }
            overlay.remove();
            completeSale('cash', v);
        };
    }

    async function completeSale(method, cashReceived) {
        if (!cashCart.length) { setCashStatus('Чек пуст'); return; }
        if (!window.WhCore) { setCashStatus('Склад не загружен'); return; }

        const hadTab = !!activeTabId;
        const subtotal = cashSubtotal();
        const discountAmount = cashDiscountAmount();
        const total = cashTotal();
        if (!(total > 0)) { setCashStatus('Сумма чека ноль'); return; }

        for (let i = 0; i < cashCart.length; i++) {
            const line = cashCart[i];
            const item = cashItems().find(function (x) { return String(x.id) === String(line.id); });
            if (!item) {
                setCashStatus('⚠️ «' + line.name + '» больше нет на складе');
                renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
                renderCashCart();
                return;
            }
            if (Number(item.qty) < line.qty) {
                setCashStatus('⚠️ «' + line.name + '»: в чеке ' + line.qty + ', на складе ' +
                    Number(item.qty) + ' ' + (item.unit || ''));
                renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
                renderCashCart();
                return;
            }
        }

        // Без открытой смены чек не попадёт в кассу: предлагаем открыть смену,
        // а продажу продолжаем только если смена действительно открыта.
        if (!activeShift()) {
            await openShift();
            if (!activeShift()) {
                setCashStatus('Смена не открыта — продажа отменена');
                return;
            }
        }

        const saleId = 'retail_' + Date.now();
        let shiftId = null;
        const finIds = [];
        const opIds = [];
        const receiptItems = cashCart.map(function (l) {
            let age18 = false;
            try { const wi = WhCore.getItem(l.id); age18 = !!(wi && wi.age18); } catch (e) {}
            return { id: l.id, name: l.name, unit: l.unit, qty: l.qty, price: l.price,
                discount: Math.max(0, Math.min(100, Number(l.discount) || 0)), age18: age18 };
        });
        try {
            cashCart.forEach(function (line) {
                const op = WhCore.post({
                    itemId: line.id,
                    type: 'sale',
                    qty: line.qty,
                    salePrice: line.price,
                    source: 'retail',
                    note: 'Чек ' + saleId
                });
                if (op && op.id) opIds.push(op.id);
                if (op && op.financeId) finIds.push(op.financeId);
            });

            finIds.forEach(function (id) {
                const f = financeData.find(function (x) { return String(x.id) === String(id); });
                if (f) { f.voided = true; f.status = 'voided'; }
            });
            persistFin();

            const saleCashier = (activeShift() && activeShift().cashier) ? activeShift().cashier : '';
            const finRec = addFinanceRecord('income', 'Розница', total,
                'Чек ' + saleId + ' · ' + (method === 'cash' ? 'наличные' : 'карта') +
                (saleCashier ? ' · ' + saleCashier : ''), 'materials', method);

            shiftId = recordShiftSale(method, total);

            const shNow = activeShift();
            const shList = loadShifts();
            const shIdx = shNow ? shList.findIndex(function (x) { return String(x.id) === String(shNow.id); }) : -1;
            const shiftNumber = shNow ? String(shNow.number || (shIdx + 1)) : '';

            const receipts = loadReceipts();
            const receipt = {
                id: saleId,
                number: nextReceiptNumber(receipts),
                date: new Date().toISOString(),
                items: receiptItems,
                subtotal: subtotal,
                discountPercent: 0,
                discountAmount: discountAmount,
                total: total,
                payment: method,
                cashier: (function () { const sh = activeShift(); return sh && sh.cashier ? sh.cashier : ''; })(),
                cashReceived: method === 'cash' ? (Number(cashReceived) || total) : null,
                change: method === 'cash' ? Math.max(0, (Number(cashReceived) || total) - total) : 0,
                objectId: (typeof currentObject !== 'undefined' && currentObject) ? currentObject : null,
                financeId: finRec ? finRec.id : null,
                opIds: opIds,
                table: currentTable || null,
                shiftId: shiftId,
                shiftNumber: shiftNumber,
                status: 'paid'
            };
            receipts.unshift(receipt);
            persistReceipts(receipts);

            if (activeTabId) {
                const tabs = loadTabs().filter(function (x) { return String(x.id) !== String(activeTabId); });
                persistTabs(tabs);
            }
            activeTabId = null;
            currentTable = null;

            try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}
            try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
            try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}

            if (hadTab) {
                cashCart = copyCart(mainCart);
                cashDiscount = Number(mainDiscount) || 0;
                mainCart = [];
                mainDiscount = 0;
            } else {
                cashCart = [];
                cashDiscount = 0;
            }
            cashSavedReceipt = receipt;
            renderCashCart();
            updateCashPayUI();
            updateHoldLabel();
            setCashStatus('✅ Чек №' + receipt.number + ' на ' + money(total) + ' сохранён');
            renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
        } catch (e) {
            setCashStatus('⚠️ ' + e.message);
        }
    }

    function renderCash() {
        ensureCashScreen();
        updateHoldLabel();
        renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
        renderCashCart();
    }

    function openCash() {
        ensureCashScreen();
        updateHoldLabel();
        switchView('cash');
    }



    function loadTabs() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('retail_open_tabs')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) {
            return [];
        }
    }

    function persistTabs(list) {
        try {
            localStorage.setItem(getStorageKey('retail_open_tabs'), JSON.stringify(list));
        } catch (e) {}
    }

    function tabTotal(tab) {
        return Math.max(0, (tab.items || []).reduce(function (s, l) {
            const base = (Number(l.qty) || 0) * (Number(l.price) || 0);
            const d = Math.max(0, Math.min(100, Number(l.discount) || 0));
            return s + base * (1 - d / 100);
        }, 0));
    }

    function syncActiveTab() {
        if (!activeTabId) return;
        const tabs = loadTabs();
        const tab = tabs.find(function (x) { return String(x.id) === String(activeTabId); });
        if (!tab) return;
        tab.items = cashCart.map(function (l) {
            return { id: l.id, name: l.name, unit: l.unit, qty: l.qty, price: l.price, discount: Number(l.discount) || 0 };
        });
        tab.discountPercent = 0;
        tab.total = tabTotal(tab);
        persistTabs(tabs);
    }

    async function holdCart() {
        if (!cashCart.length) { setCashStatus('Чек пуст'); return; }
        if (activeTabId) {
            const table = currentTable;
            syncActiveTab();
            dropCashSavedReceipt();
            exitTabMode(false);
            renderCashProducts(document.getElementById('cash-search') ? document.getElementById('cash-search').value : '');
            updateOpsButtons();
            setCashStatus('✅ Сохранено на стол №' + table);
            return;
        }
        const input = await window.alvPrompt('Номер столика', currentTable || '', { title: 'Отложить на стол' });
        if (input === null) return;
        const table = String(input).trim();
        if (!table) return;

        const tabs = loadTabs();
        let tab = tabs.find(function (x) { return String(x.table) === table && x.status === 'open'; });

        if (!tab) {
            tab = {
                id: 'tab_' + Date.now(),
                table: table,
                items: [],
                total: 0,
                openedAt: new Date().toISOString(),
                discountPercent: Number(cashDiscount) || 0,
                status: 'open'
            };
            tabs.push(tab);
        }

        cashCart.forEach(function (line) {
            const existing = (tab.items || []).find(function (x) { return String(x.id) === String(line.id); });
            if (existing) existing.qty = (Number(existing.qty) || 0) + line.qty;
            else tab.items.push({ id: line.id, name: line.name, unit: line.unit, qty: line.qty, price: line.price, discount: Number(line.discount) || 0 });
        });
        tab.discountPercent = Number(cashDiscount) || 0;
        tab.total = tabTotal(tab);
        persistTabs(tabs);

        cashCart = [];
        cashDiscount = 0;
        activeTabId = null;
        currentTable = null;
        dropCashSavedReceipt();
        renderCashCart();
        updateOpsButtons();
        updateHoldLabel();
        setCashStatus('✅ Чек оставлен на столе №' + table);
    }

    function ensureTabsScreen() {
        let view = document.getElementById('view-tabs');
        if (view) return view;

        view = document.createElement('div');
        view.id = 'view-tabs';
        view.className = 'hidden';
        view.innerHTML = `
<div class="ops-wrap">
    <div class="ops-head">
        <button type="button" class="ops-back" id="tabs-back">← Назад</button>
        <div><h2>Открытые столы</h2><div class="sub">Незакрытые чеки</div></div>
    </div>
    <div id="tabs-list"></div>
</div>`;
        document.body.appendChild(view);
        view.querySelector('#tabs-back').onclick = function () { switchView('operations'); };
        return view;
    }

    function renderTabs() {
        ensureTabsScreen();
        const box = document.getElementById('tabs-list');
        if (!box) return;

        const tabs = loadTabs().filter(function (t) { return t.status === 'open'; });
        if (!tabs.length) {
            box.innerHTML = '<div class="ops-empty">Открытых столов нет. Соберите чек в кассе и нажмите «Отложить на стол».</div>';
            return;
        }

        box.innerHTML = tabs.map(function (t) {
            const dt = new Date(t.openedAt);
            const when = isNaN(dt) ? '' : dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            return '<div class="tab-row" data-tab="' + esc(t.id) + '">' +
                '<div class="num">' + esc(t.table) + '</div>' +
                '<div class="main"><div class="title">Стол №' + esc(t.table) + '</div>' +
                '<div class="sub">' + (t.items || []).length + ' поз. · открыт ' + esc(when) + '</div></div>' +
                '<div class="sum">' + money(tabTotal(t)) + '</div></div>';
        }).join('');

        box.querySelectorAll('[data-tab]').forEach(function (el) {
            el.onclick = function () { openTab(el.getAttribute('data-tab')); };
        });
    }

    function openTab(id) {
        const tab = loadTabs().find(function (x) { return String(x.id) === String(id) && x.status === 'open'; });
        if (!tab) return;

        enterTabMode(tab);

        ensureCashScreen();
        switchView('cash');
        setTimeout(function () {
            updateHoldLabel();
            renderCashCart();
            setCashStatus('Стол №' + tab.table + ' · добавьте позиции или оплатите');
        }, 0);
    }

    function ensureShiftsScreen() {
        let view = document.getElementById('view-shifts');
        if (view) return view;
        view = document.createElement('div');
        view.id = 'view-shifts';
        view.className = 'hidden';
        view.innerHTML = '<div class="ops-wrap">' +
            '<div class="ops-head"><button type="button" class="ops-back" id="shifts-back">← Назад</button>' +
            '<div><h2>История смен</h2><div class="sub">Закрытые смены и Z-отчёты</div></div></div>' +
            '<div id="shifts-list"></div></div>';
        document.body.appendChild(view);
        view.querySelector('#shifts-back').onclick = function () { switchView('operations'); };
        return view;
    }

    function renderShifts() {
        ensureShiftsScreen();
        const box = document.getElementById('shifts-list');
        if (!box) return;
        const list = loadShifts().filter(function (x) { return x && x.status === 'closed'; })
            .sort(function (a, b) { return new Date(b.closedAt || 0) - new Date(a.closedAt || 0); });
        if (!list.length) {
            box.innerHTML = '<div class="ops-empty">Закрытых смен пока нет.</div>';
            return;
        }
        box.innerHTML = list.map(function (sh, idx) {
            const dt = new Date(sh.closedAt || sh.openedAt);
            const when = isNaN(dt) ? '' : dt.toLocaleDateString('ru-RU') + ' ' +
                dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            const total = (Number(sh.cashSales) || 0) + (Number(sh.cardSales) || 0);
            const diff = Number(sh.discrepancy) || 0;
            const diffText = diff === 0 ? 'без расхождений'
                : (diff < 0 ? 'недостача ' : 'излишек ') + money(Math.abs(diff));
            return '<button type="button" class="ops-receipts" data-num="' + idx + '" style="display:block;text-align:left;">' +
                '<div style="display:flex;justify-content:space-between;gap:8px;">' +
                '<span>' + esc(when) + '</span><b style="color:#00ff88;">' + money(total) + '</b></div>' +
                '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px;font-size:11px;color:#8a949c;">' +
                '<span>' + esc(sh.cashier || 'без имени') + '</span>' +
                '<span style="color:' + (diff < 0 ? '#ff6b6b' : (diff > 0 ? '#ffd54a' : '#8a949c')) + ';">' +
                diffText + '</span></div></button>';
        }).join('');
        box.querySelectorAll('[data-num]').forEach(function (b) {
            b.onclick = function () {
                const sh = list[Number(b.getAttribute('data-num'))];
                if (sh) showZReport(sh);
            };
        });
    }

    function openShifts() {
        ensureShiftsScreen();
        switchView('shifts');
    }

    function openTabs() {
        ensureTabsScreen();
        switchView('tabs');
    }

    function loadReceipts() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('retail_receipts')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) {
            return [];
        }
    }

    function persistReceipts(list) {
        try {
            localStorage.setItem(getStorageKey('retail_receipts'), JSON.stringify(list));
        } catch (e) {}
    }

    function nextReceiptNumber(list) {
        let max = 0;
        (list || []).forEach(function (r) { max = Math.max(max, Number(r.number) || 0); });
        return max + 1;
    }

    function ensureReceiptsScreen() {
        let view = document.getElementById('view-receipts');
        if (view) return view;

        view = document.createElement('div');
        view.id = 'view-receipts';
        view.className = 'hidden';
        view.innerHTML = `
<div class="ops-wrap">
    <div class="ops-head">
        <button type="button" class="ops-back" id="receipts-back">← Назад</button>
        <div><h2>Чеки</h2><div class="sub">История продаж в розницу</div></div>
    </div>
    <div id="receipts-list"></div>
</div>`;
        document.body.appendChild(view);
        view.querySelector('#receipts-back').onclick = function () { switchView('operations'); };
        return view;
    }

    function renderReceipts() {
        ensureReceiptsScreen();
        const box = document.getElementById('receipts-list');
        if (!box) return;

        const list = loadReceipts();
        if (!list.length) {
            box.innerHTML = '<div class="ops-empty">Чеков пока нет. Сделайте первую продажу в кассе.</div>';
            return;
        }

        box.innerHTML = list.map(function (r) {
            const dt = new Date(r.date);
            const when = isNaN(dt) ? '' : dt.toLocaleDateString('ru-RU') + ' ' +
                dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            const pay = r.payment === 'card' ? 'карта' : 'наличные';
            const tableText = r.table ? ' · стол №' + esc(r.table) : '';
            const statusText = r.status === 'returned' ? ' · возвращён' : (r.status === 'partial' ? ' · частичный возврат' : '');
            return '<div class="ops-row" data-receipt="' + esc(r.id) + '">' +
                '<div class="ico">🧾</div><div class="main">' +
                '<div class="title">Чек №' + esc(r.number) + ' · ' + money(r.total) + '</div>' +
                '<div class="sub">' + esc(when) + tableText + ' · ' + (r.items || []).length + ' поз. · ' + pay + statusText + '</div></div>' +
                '<div class="amount" style="color:#00ff88;">' + money(r.total) + '</div></div>';
        }).join('');

        box.querySelectorAll('[data-receipt]').forEach(function (el) {
            el.onclick = function () { openReceiptDetail(el.getAttribute('data-receipt')); };
        });
    }

    function openReceiptDetail(id) {
        const receipt = loadReceipts().find(function (r) { return String(r.id) === String(id); });
        if (!receipt) return;

        const dt = new Date(receipt.date);
        const when = isNaN(dt) ? '' : dt.toLocaleDateString('ru-RU') + ' ' +
            dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const pay = receipt.payment === 'card' ? 'карта' : 'наличные';

        const shiftNo = receiptShiftNumber(receipt);
        const rset = (typeof settings !== 'undefined' && settings) ? settings : {};
        const rbCompany = String(rset.company || receiptHeader() || '').trim();
        const rbAddress = String(typeof currentObject !== 'undefined' ? (currentObject || '') : '').trim();
        let rbLogo = '';
        try { rbLogo = localStorage.getItem('my_logo') || ''; } catch (e) {}
        const rbAge = (getMode() !== 'foreman' && (receipt.items || []).some(function (it) { return !!it.age18; })) ? '18+' : '';

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Чек №' + esc(receipt.number) + '</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            '<div class="receipt-brand">' +
                (rbLogo ? '<img src="' + esc(rbLogo) + '" alt="">' : '') +
                '<div class="rb-name">' + esc(rbCompany) + '</div>' +
                (rbAddress ? '<div class="rb-addr">' + esc(rbAddress) + '</div>' : '') +
                (rbAge ? '<div class="rb-age">' + rbAge + '</div>' : '') +
            '</div>' +
            '<div class="receipt-meta">' + esc(when) +
            (shiftNo ? ' · Смена №' + esc(shiftNo) : '') +
            (receipt.table ? ' · стол №' + esc(receipt.table) : '') +
            (receipt.cashier ? ' · ' + esc(receipt.cashier) : '') + ' · ' + pay +
            (Number(receipt.discountAmount) > 0 ? ' · скидка ' + money(receipt.discountAmount) : '') +
            (receipt.status === 'returned' ? ' · <b style="color:#ff6b6b;">возвращён</b>' : '') + '</div>' +
            '<div class="receipt-items-head"><span>Товар</span><span>Кол.</span><span>Цена</span><span>Сумма</span></div>' +
            '<div class="receipt-items">' + (receipt.items || []).map(function (it) {
                const done = Number((receipt.returned || {})[it.id]) || 0;
                const left = Math.max(0, Number(it.qty) - done);
                const btn = left > 0
                    ? '<button type="button" class="receipt-return-btn" data-return-item="' + esc(it.id) + '">↩</button>'
                    : '<span class="receipt-returned">возвращено</span>';
                return '<div class="receipt-item">' +
                    '<span class="ri-name"><b>' + esc(it.name) + '</b>' +
                        (done > 0 ? '<br><small style="color:#ff9b9b;">возвращено ' + done + '</small>' : '') +
                    '</span>' +
                    '<span class="ri-qty">' + it.qty + '<br><small>' + esc(it.unit || '') + '</small></span>' +
                    '<span class="ri-price">' + money(it.price) + '</span>' +
                    '<span class="ri-sum">' + money(it.qty * it.price) + '<br>' + btn + '</span>' +
                '</div>';
            }).join('') + '</div>' +
            '<div class="cash-total"><span>Итого</span><b>' + money(receipt.total) + '</b></div>' +
            (receipt.status === 'returned'
                ? '<div class="cash-status">Чек возвращён полностью</div>'
                : '<button type="button" class="ops-save" id="repeat-receipt">Повторить чек</button>' +
                  '<button type="button" class="ops-save" id="return-receipt" style="background:#2a1414;color:#ff8a8a;border:1px solid #7a3030;margin-top:8px;">↩ Вернуть весь чек</button>' +
                  '<div class="cash-status">Одну позицию можно вернуть кнопкой ↩ рядом с ней</div>') +
            '<button type="button" class="ops-receipts" id="print-receipt" style="margin-top:8px;">🖨 Печать чека</button>' +
            '<button type="button" class="ops-receipts" id="save-receipt-pdf" style="margin-top:8px;">Сохранить PDF</button>' +
            '<button type="button" class="ops-receipts" id="share-receipt-pdf" style="margin-top:8px;">Поделиться PDF</button>' +
            '</div>';
        document.body.appendChild(overlay);

        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        const repeatBtn = overlay.querySelector('#repeat-receipt');
        if (repeatBtn) repeatBtn.onclick = function () {
            overlay.remove();
            repeatReceipt(receipt);
        };
        const returnBtn = overlay.querySelector('#return-receipt');
        if (returnBtn) returnBtn.onclick = function () {
            returnReceipt(receipt, overlay);
        };
        overlay.querySelectorAll('[data-return-item]').forEach(function (btn) {
            btn.onclick = function () {
                returnOneItem(receipt, btn.getAttribute('data-return-item'), overlay);
            };
        });
        const printBtn = overlay.querySelector('#print-receipt');
        if (printBtn) printBtn.onclick = function () { printReceipt(receipt); };
        const savePdfBtn = overlay.querySelector('#save-receipt-pdf');
        if (savePdfBtn) savePdfBtn.onclick = function () { saveReceiptPdf(receipt); };
        const sharePdfBtn = overlay.querySelector('#share-receipt-pdf');
        if (sharePdfBtn) sharePdfBtn.onclick = function () { shareReceiptPdf(receipt); };
    }

    function repeatReceipt(receipt) {
        dropCashSavedReceipt();
        cashCart = [];
        (receipt.items || []).forEach(function (it) {
            const live = cashItems().find(function (x) { return String(x.id) === String(it.id); });
            if (!live) return;
            const qty = Math.min(Number(it.qty) || 0, Number(live.qty) || 0);
            if (!(qty > 0)) return;
            cashCart.push({
                id: live.id,
                name: live.name,
                unit: live.unit || '',
                qty: qty,
                price: Number(it.price) || cashPrice(live),
                stock: Number(live.qty) || 0,
                discount: Number(it.discount) || 0
            });
        });

        if (!cashCart.length) {
            try { statusDiv.innerText = '⚠️ Товаров из чека нет на складе'; } catch (e) {}
            return;
        }

        cashDiscount = 0;
        ensureCashScreen();
        switchView('cash');
        setTimeout(function () {
            renderCashCart();
            setCashStatus('Чек №' + receipt.number + ' перенесён в кассу');
        }, 0);
    }


    async function returnReceipt(receipt, overlay) {
        if (!receipt || receipt.status === 'returned') return;
        if (!window.WhCore) return;
        if (!(await requireOwner())) return;

        const returnedMap = receipt.returned || {};
        const restItems = (receipt.items || []).map(function (it) {
            const done = Number(returnedMap[it.id]) || 0;
            const left = Math.max(0, (Number(it.qty) || 0) - done);
            const disc = Math.max(0, Math.min(100, Number(it.discount) || 0));
            return { it: it, left: left, sum: left * (Number(it.price) || 0) * (1 - disc / 100) };
        }).filter(function (x) { return x.left > 0; });

        if (!restItems.length) return;
        const restTotal = Math.round(restItems.reduce(function (s, x) { return s + x.sum; }, 0) * 100) / 100;
        if (!(await window.alvConfirm('Вернуть чек №' + receipt.number + ' на ' + money(restTotal) + '?', { title: 'Возврат чека', ok: 'Вернуть' }))) return;

        const finIds = [];
        const opIds = [];
        try {
            restItems.forEach(function (x) {
                const live = WhCore.getItem(x.it.id);
                const op = WhCore.post({
                    itemId: x.it.id,
                    type: 'in',
                    qty: x.left,
                    unitCost: live ? (Number(live.avgCost) || 0) : 0,
                    paid: false,
                    source: 'retail_return',
                    note: 'Возврат чека ' + receipt.id
                });
                if (op && op.id) opIds.push(op.id);
                if (op && op.financeId) finIds.push(op.financeId);
            });

            finIds.forEach(function (id) {
                const f = financeData.find(function (x) { return String(x.id) === String(id); });
                if (f) { f.voided = true; f.status = 'voided'; }
            });
            persistFin();

            const refund = addFinanceRecord('expense', 'Возврат', restTotal,
                'Возврат чека №' + receipt.number, 'materials', receipt.payment === 'card' ? 'card' : 'cash');
            recordShiftMovement('expense', receipt.payment === 'card' ? 'card' : 'cash', restTotal);

            const all = loadReceipts();
            const row = all.find(function (r) { return String(r.id) === String(receipt.id); });
            if (row) {
                row.returned = row.returned || {};
                restItems.forEach(function (x) { row.returned[x.it.id] = Number(x.it.qty) || 0; });
                row.refundTotal = (Number(row.refundTotal) || 0) + restTotal;
                row.status = 'returned';
                row.returnedAt = new Date().toISOString();
                row.refundFinanceId = refund ? refund.id : null;
                row.returnOpIds = opIds;
                persistReceipts(all);
            }

            try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}
            try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
            try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}
            renderShiftBlock();
            renderReceipts();
            if (overlay) overlay.remove();
            try { statusDiv.innerText = '↩️ Чек №' + receipt.number + ' возвращён'; speak('Возврат'); } catch (e) {}
        } catch (e) {
            try { statusDiv.innerText = '⚠️ ' + e.message; speak('Ошибка'); } catch (e2) {}
        }
    }


    async function returnOneItem(receipt, itemId, overlay) {
        if (!receipt || !window.WhCore) return;
        if (!(await requireOwner())) return;
        const item = (receipt.items || []).find(function (x) { return String(x.id) === String(itemId); });
        if (!item) return;
        const done = Number((receipt.returned || {})[item.id]) || 0;
        const left = Math.max(0, Number(item.qty) - done);
        if (!(left > 0)) return;

        const raw = await window.alvPrompt('Сколько вернуть? Максимум ' + left, String(left), { title: 'Возврат позиции', ok: 'Вернуть' });
        if (raw === null) return;
        const qty = Math.min(left, Math.max(0, parseFloat(String(raw).replace(',', '.')) || 0));
        if (!(qty > 0)) return;

        try {
            const live = WhCore.getItem(item.id);
            WhCore.post({
                itemId: item.id,
                type: 'in',
                qty: qty,
                unitCost: live ? (Number(live.avgCost) || 0) : 0,
                paid: false,
                source: 'retail_return',
                note: 'Частичный возврат чека ' + receipt.id
            });

            const itemDisc = Math.max(0, Math.min(100, Number(item.discount) || 0));
            const refund = qty * (Number(item.price) || 0) * (1 - itemDisc / 100);
            addFinanceRecord('expense', 'Возврат', refund,
                'Возврат чека №' + receipt.number + ': ' + item.name, 'materials', receipt.payment === 'card' ? 'card' : 'cash');
            recordShiftMovement('expense', receipt.payment === 'card' ? 'card' : 'cash', refund);

            const all = loadReceipts();
            const row = all.find(function (r) { return String(r.id) === String(receipt.id); });
            if (row) {
                row.returned = row.returned || {};
                row.returned[item.id] = done + qty;
                row.refundTotal = (Number(row.refundTotal) || 0) + refund;
                const allReturned = (row.items || []).every(function (x) {
                    return (Number((row.returned || {})[x.id]) || 0) >= Number(x.qty);
                });
                row.status = allReturned ? 'returned' : 'partial';
                row.returnedAt = new Date().toISOString();
                persistReceipts(all);
            }

            try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}
            try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
            try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}
            renderShiftBlock();
            renderReceipts();
            if (overlay) overlay.remove();
            try { statusDiv.innerText = '↩️ Возврат: ' + item.name + ' × ' + qty; speak('Возврат'); } catch (e) {}
        } catch (e) {
            try { statusDiv.innerText = '⚠️ ' + e.message; speak('Ошибка'); } catch (e2) {}
        }
    }


    function receiptText(receipt) {
        const dt = new Date(receipt.date);
        const when = isNaN(dt) ? '' : dt.toLocaleString('ru-RU');
        const pay = receipt.payment === 'card' ? 'карта' : 'наличные';
        const lines = [];
        lines.push(receiptHeader() + ' · чек №' + receipt.number);
        lines.push(when);
        if (receipt.table) lines.push('Стол №' + receipt.table);
        const txtShiftNo = receiptShiftNumber(receipt);
        if (receipt.cashier || txtShiftNo) {
            lines.push('Смена' + (txtShiftNo ? ' №' + txtShiftNo : '') +
                (receipt.cashier ? ': ' + receipt.cashier : ''));
        }
        if (getMode() !== 'foreman' && (receipt.items || []).some(function (it) { return !!it.age18; })) {
            lines.push('18+');
        }
        lines.push('');
        (receipt.items || []).forEach(function (it) {
            const done = Number((receipt.returned || {})[it.id]) || 0;
            lines.push(it.name + ' × ' + it.qty + ' ' + (it.unit || '') + ' = ' + money(it.qty * it.price) +
                (done > 0 ? ' (возвращено ' + done + ')' : ''));
        });
        lines.push('');
        if (Number(receipt.discountAmount) > 0) {
            lines.push('Сумма: ' + money(receipt.subtotal || receipt.total));
            lines.push('Скидка: −' + money(receipt.discountAmount || 0));
        }
        lines.push('ИТОГО: ' + money(receipt.total));
        lines.push('Оплата: ' + pay);
        if (receipt.payment === 'cash' && Number(receipt.cashReceived) > 0) {
            lines.push('Получено: ' + money(receipt.cashReceived));
            lines.push('Сдача: ' + money(receipt.change || 0));
        }
        if (receipt.status === 'returned') lines.push('Статус: возвращён');
        else if (receipt.status === 'partial') lines.push('Статус: частичный возврат');
        return lines.join('\n');
    }

    function shareReceipt(receipt) {
        const text = receiptText(receipt);

        if (navigator.share) {
            navigator.share({ title: 'Чек №' + receipt.number, text: text }).catch(function () {
                showReceiptText(receipt, text);
            });
            return;
        }
        showReceiptText(receipt, text);
    }

    function showReceiptText(receipt, text) {
        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Чек №' + esc(receipt.number) + '</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            '<textarea class="receipt-text" readonly></textarea>' +
            '<button type="button" class="ops-save" id="copy-receipt">Скопировать текст</button>' +
            '</div>';
        document.body.appendChild(overlay);
        const area = overlay.querySelector('textarea');
        area.value = text;
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#copy-receipt').onclick = function () {
            try {
                area.select();
                document.execCommand('copy');
                try { statusDiv.innerText = '📋 Чек скопирован'; } catch (e) {}
            } catch (e) {
                try { statusDiv.innerText = 'Выделите текст и скопируйте вручную'; } catch (e2) {}
            }
        };
    }


    function receiptHeader() {
        try {
            return String(localStorage.getItem('retail_receipt_header') || '').trim() || 'ALVENIMA';
        } catch (e) {
            return 'ALVENIMA';
        }
    }

    function ensureReceiptHeaderSetting() {
        const view = document.getElementById('view-settings');
        if (!view) return;
        if (document.getElementById('receipt-header-input')) return;

        const container = view.querySelector('.container') || view;
        const card = document.createElement('div');
        card.className = 'form-card';
        card.style.marginBottom = '20px';
        card.innerHTML = '<div class="input-wrapper"><input type="text" id="receipt-header-input" placeholder=" " maxlength="40"><label>Название в чеке</label></div>' +
            '<div style="font-size:11px;color:#8a949c;margin-top:-10px;">Этот текст будет в PDF и тексте чека вместо ALVENIMA.</div>';

        const firstDivider = container.querySelector('.divider');
        if (firstDivider) container.insertBefore(card, firstDivider);
        else container.insertBefore(card, container.firstChild);

        const input = card.querySelector('#receipt-header-input');
        input.value = receiptHeader();
        input.oninput = function () {
            try {
                const value = String(input.value || '').trim();
                if (value) localStorage.setItem('retail_receipt_header', value);
                else localStorage.removeItem('retail_receipt_header');
            } catch (e) {}
        };
    }

    function receiptPdfHtml(receipt) {
        const dt = new Date(receipt.date);
        const when = isNaN(dt) ? '' : dt.toLocaleString('ru-RU');
        const pay = receipt.payment === 'card' ? 'Карта' : 'Наличные';
        const rows = (receipt.items || []).map(function (it) {
            const done = Number((receipt.returned || {})[it.id]) || 0;
            return '<tr><td style="padding:5px 0;overflow-wrap:anywhere;word-break:break-word;">' + esc(it.name) +
                (done > 0 ? '<br><span style="font-size:11px;color:#a00;">возвращено ' + done + '</span>' : '') +
                '</td><td style="text-align:center;">' + it.qty + '</td><td style="text-align:right;">' +
                money(it.price) + '</td><td style="text-align:right;">' +
                money(it.qty * it.price) + '</td></tr>';
        }).join('');

        const st = (typeof settings !== 'undefined' && settings) ? settings : {};
        const company = String(st.company || receiptHeader() || '').trim();
        const address = String(typeof currentObject !== 'undefined' ? (currentObject || '') : '').trim();
        const phone = String(st.phone || '').trim();
        const cashier = String(receipt.cashier || '').trim();
        const shiftNo = receiptShiftNumber(receipt);
        const ageNote = (getMode() !== 'foreman' && (receipt.items || []).some(function (it) { return !!it.age18; })) ? '18+' : '';
        let logo = '';
        try { logo = localStorage.getItem('my_logo') || ''; } catch (e) {}
        const logoHtml = logo
            ? '<img src="' + esc(logo) + '" style="max-height:46px;max-width:140px;object-fit:contain;margin-bottom:8px;">'
            : '';

        return '<div style="width:340px;padding:18px;background:#fff;color:#000;font-family:Arial,sans-serif;font-size:14px;line-height:1.35;">' +
            '<div style="text-align:center;padding-bottom:10px;border-bottom:1px solid #000;">' +
                logoHtml +
                '<div style="font-size:19px;font-weight:800;letter-spacing:.5px;">' + esc(company) + '</div>' +
                (address ? '<div style="font-size:13px;margin-top:4px;">' + esc(address) + '</div>' : '') +
                (cashier ? '<div style="font-size:13px;margin-top:6px;">Продавец: <b>' + esc(cashier) + '</b></div>' : '') +
                (shiftNo ? '<div style="font-size:13px;margin-top:3px;">Смена №' + esc(shiftNo) + '</div>' : '') +
                (phone ? '<div style="font-size:13px;margin-top:3px;">Тел: ' + esc(phone) + '</div>' : '') +
                (ageNote ? '<div style="font-size:12px;font-weight:800;color:#a00;margin-top:4px;">' + ageNote + '</div>' : '') +
            '</div>' +
            '<div style="font-size:13px;margin:9px 0 4px;">Чек №' + esc(receipt.number) +
                (when ? ' · ' + esc(when) : '') + '</div>' +
            (receipt.table ? '<div style="font-size:13px;margin-bottom:4px;">Стол №' + esc(receipt.table) + '</div>' : '') +
            '<hr style="border:none;border-top:1px dashed #777;margin:8px 0;">' +
            '<table style="width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed;">' +
            '<thead><tr><th style="text-align:left;padding-bottom:4px;width:42%;">Товар</th><th style="padding-bottom:4px;width:14%;">Кол.</th><th style="text-align:right;padding-bottom:4px;width:18%;">Цена</th><th style="text-align:right;padding-bottom:4px;width:26%;">Сумма</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table>' +
            '<hr style="border:none;border-top:1px dashed #777;margin:8px 0;">' +
            (Number(receipt.discountAmount) > 0 ? '<div style="display:flex;justify-content:space-between;font-size:13px;"><span>Скидка</span><span>−' + money(receipt.discountAmount || 0) + '</span></div>' : '') +
            '<div style="display:flex;justify-content:space-between;font-size:18px;font-weight:800;margin-top:7px;"><span>ИТОГО</span><span>' + money(receipt.total) + '</span></div>' +
            '<div style="font-size:13px;margin-top:7px;">Оплата: ' + pay + '</div>' +
            (receipt.payment === 'cash' && Number(receipt.cashReceived) > 0
                ? '<div style="font-size:13px;">Получено: ' + money(receipt.cashReceived) + '</div>' +
                  '<div style="font-size:13px;">Сдача: ' + money(receipt.change || 0) + '</div>'
                : '') +
            (receipt.status === 'returned' ? '<div style="font-size:13px;color:#a00;margin-top:6px;">Возвращён</div>' : '') +
            (receipt.status === 'partial' ? '<div style="font-size:13px;color:#a00;margin-top:6px;">Частичный возврат</div>' : '') +
            '<div style="text-align:center;font-size:12px;margin-top:14px;">Спасибо за покупку</div>' +
            '</div>';
    }

    async function buildReceiptPdf(receipt) {
        if (!window.jspdf || !window.html2canvas) throw new Error('PDF-библиотеки не загружены');

        const tempDiv = document.createElement('div');
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '-9999px';
        tempDiv.innerHTML = receiptPdfHtml(receipt);
        document.body.appendChild(tempDiv);

        try {
            const canvas = await window.html2canvas(tempDiv, { scale: 2, backgroundColor: '#ffffff' });
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: [80, 220] });
            const pageWidth = 80;
            const margin = 4;
            const imgWidth = pageWidth - margin * 2;
            const imgHeight = canvas.height * (imgWidth / canvas.width);
            const img = canvas.toDataURL('image/png');
            doc.addImage(img, 'PNG', margin, margin, imgWidth, Math.min(imgHeight, 210));
            return doc.output('datauristring');
        } finally {
            if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);
        }
    }

    function printReceipt(receipt) {
        let addr = '';
        try { addr = String(localStorage.getItem('printer_address') || '').trim(); } catch (e) {}
        if (!addr) {
            window.alvAlert('Принтер не выбран. Откройте Настройки → Печать чеков.', { title: 'Принтер' });
            return;
        }
        if (!window.AndroidApp || typeof window.AndroidApp.printReceipt !== 'function') {
            window.alvAlert('Печать доступна только в приложении.', { title: 'Принтер' });
            return;
        }
        let width = 32;
        try { width = Number(localStorage.getItem('printer_width')) === 80 ? 48 : 32; } catch (e) {}
        let text = receiptText(receipt);
        if (typeof window.sanitizePrinterText === 'function') text = window.sanitizePrinterText(text);
        if (typeof window.wrapPrinterText === 'function') text = window.wrapPrinterText(text, width);
        const send = function () {
            window.onReceiptPrintResult = function (ok, message) {
                try {
                    statusDiv.innerText = ok ? '🖨 Чек отправлен на печать' : '⚠️ ' + (message || 'Ошибка печати');
                } catch (e) {}
            };
            try { statusDiv.innerText = '🖨 Отправляем на печать…'; } catch (e) {}
            window.AndroidApp.printReceipt(text, addr);
        };
        if (typeof window.ensurePrinterPermission === 'function') window.ensurePrinterPermission(send);
        else send();
    }

    async function saveReceiptPdf(receipt) {
        try {
            const data = await buildReceiptPdf(receipt);
            if (window.AndroidApp && window.AndroidApp.savePdfAndOpen) {
                window.AndroidApp.savePdfAndOpen(data);
            } else if (window.AndroidApp && window.AndroidApp.savePdf) {
                const b64 = String(data).indexOf(',') >= 0 ? String(data).split(',')[1] : String(data);
                window.AndroidApp.savePdf(b64);
            } else {
                showReceiptText(receipt, receiptText(receipt));
            }
            try { statusDiv.innerText = '📄 PDF чека сохранён'; } catch (e) {}
        } catch (e) {
            try { statusDiv.innerText = '⚠️ ' + e.message; } catch (e2) {}
            showReceiptText(receipt, receiptText(receipt));
        }
    }

    async function shareReceiptPdf(receipt) {
        try {
            const data = await buildReceiptPdf(receipt);
            if (window.AndroidApp && window.AndroidApp.sharePdf) {
                window.AndroidApp.sharePdf(data);
            } else {
                showReceiptText(receipt, receiptText(receipt));
            }
            try { statusDiv.innerText = '📤 PDF чека отправлен'; } catch (e) {}
        } catch (e) {
            try { statusDiv.innerText = '⚠️ ' + e.message; } catch (e2) {}
            showReceiptText(receipt, receiptText(receipt));
        }
    }

    function openReceipts() {
        ensureReceiptsScreen();
        switchView('receipts');
    }


    function loadShifts() {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey('retail_shifts')));
            return Array.isArray(raw) ? raw : [];
        } catch (e) {
            return [];
        }
    }

    function persistShifts(list) {
        try {
            localStorage.setItem(getStorageKey('retail_shifts'), JSON.stringify(list));
        } catch (e) {}
    }

    function activeShift() {
        const list = loadShifts();
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i] && list[i].status === 'open') return list[i];
        }
        return null;
    }

    function receiptShiftNumber(receipt) {
        if (receipt && receipt.shiftNumber) return String(receipt.shiftNumber);
        const list = loadShifts();
        if (receipt && receipt.shiftId) {
            const i = list.findIndex(function (x) { return String(x.id) === String(receipt.shiftId); });
            if (i >= 0) return String(list[i].number || (i + 1));
        }
        return '';
    }

    function recordShiftSale(method, total) {
        const shift = activeShift();
        if (!shift) return null;
        const list = loadShifts();
        const row = list.find(function (s) { return String(s.id) === String(shift.id); });
        if (!row) return null;
        row.receipts = (Number(row.receipts) || 0) + 1;
        if (method === 'card') row.cardSales = (Number(row.cardSales) || 0) + total;
        else row.cashSales = (Number(row.cashSales) || 0) + total;
        persistShifts(list);
        return row.id;
    }


    function recordShiftMovement(kind, method, amount) {
        const shift = activeShift();
        if (!shift) return;
        const list = loadShifts();
        const row = list.find(function (s) { return String(s.id) === String(shift.id); });
        if (!row) return;
        if (kind === 'income') {
            if (method === 'card') row.cardIncome = (Number(row.cardIncome) || 0) + amount;
            else row.cashIncome = (Number(row.cashIncome) || 0) + amount;
        } else {
            if (method === 'card') row.cardExpenses = (Number(row.cardExpenses) || 0) + amount;
            else row.cashExpenses = (Number(row.cashExpenses) || 0) + amount;
            row.expenses = (Number(row.expenses) || 0) + amount;
        }
        persistShifts(list);
    }

    function pickStaff(staff) {
        return new Promise(function (resolve) {
            const overlay = document.createElement('div');
            overlay.className = 'ops-overlay';
            overlay.innerHTML = '<div class="ops-sheet">' +
                '<div class="ops-sheet-head"><h3>Кто на смене?</h3><button type="button" class="ops-close">✕</button></div>' +
                staff.map(function (p, i) {
                    return '<button type="button" class="ops-receipts" data-pick="' + i + '" style="justify-content:center;text-align:center;">' +
                        esc(p.name) + '</button>';
                }).join('') +
                '</div>';
            document.body.appendChild(overlay);
            const done = function (v) { overlay.remove(); resolve(v); };
            overlay.querySelector('.ops-close').onclick = function () { done(null); };
            overlay.onclick = function (e) { if (e.target === overlay) done(null); };
            overlay.querySelectorAll('[data-pick]').forEach(function (b) {
                b.onclick = function () { done(staff[Number(b.getAttribute('data-pick'))]); };
            });
        });
    }

    async function openShift() {
        const staff = loadStaff();
        let cashier = '';
        if (staff.length) {
            let allowed = false;
            for (let attempt = 0; attempt < 3 && !allowed; attempt++) {
                const person = await pickStaff(staff);
                if (!person) return;
                const pin = await window.alvPrompt('PIN сотрудника ' + person.name, '', { title: 'Подтверждение' });
                if (pin === null) return;
                if (pinHash(pin) === person.pin) {
                    cashier = person.name;
                    allowed = true;
                } else {
                    try { speak('Неверный PIN'); } catch (e) {}
                    await window.alvAlert('Неверный PIN. Смена не открыта.', { title: 'Доступ запрещён', danger: true });
                }
            }
            if (!allowed) return;
        }

        const raw = await window.alvPrompt('Наличных в кассе на начало смены', '0', { title: 'Открытие смены' });
        if (raw === null) return;
        const opening = parseFloat(String(raw).replace(',', '.')) || 0;
        const list = loadShifts();
        list.push({
            id: 'shift_' + Date.now(),
            number: list.length + 1,
            openedAt: new Date().toISOString(),
            closedAt: null,
            cashier: cashier,
            openingCash: opening,
            cashSales: 0,
            cardSales: 0,
            cashIncome: 0,
            cardIncome: 0,
            cashExpenses: 0,
            cardExpenses: 0,
            receipts: 0,
            expenses: 0,
            countedCash: 0,
            expectedCash: 0,
            discrepancy: 0,
            status: 'open'
        });
        persistShifts(list);
        renderShiftBlock();
        renderOperations();
    }

    async function closeShift() {
        const shift = activeShift();
        if (!shift) return;

        const openTabs = loadTabs().filter(function (t) { return t && t.status === 'open'; });
        if (openTabs.length) {
            const sum = openTabs.reduce(function (s, t) { return s + tabTotal(t); }, 0);
            const ok = await window.alvConfirm('Открытых столов: ' + openTabs.length + ' на ' + money(sum) +
                '.\n\nОни останутся открытыми и перейдут в следующую смену.', { title: 'Закрытие смены', ok: 'Закрыть' });
            if (!ok) return;
        }

        const raw = await window.alvPrompt('Сколько наличных фактически в кассе?', '', { title: 'Закрытие смены' });
        if (raw === null) return;

        const counted = parseFloat(String(raw).replace(',', '.')) || 0;
        const list = loadShifts();
        const row = list.find(function (s) { return String(s.id) === String(shift.id); });
        if (!row) return;

        const expected = (Number(row.openingCash) || 0) + (Number(row.cashSales) || 0) +
            (Number(row.cashIncome) || 0) - (Number(row.cashExpenses) || 0);
        row.closedAt = new Date().toISOString();
        row.countedCash = counted;
        row.expectedCash = expected;
        row.discrepancy = counted - expected;
        row.status = 'closed';
        persistShifts(list);

        renderShiftBlock();
        renderOperations();
        showZReport(row);
    }

    function renderShiftBlock() {
        const box = document.getElementById('ops-shift');
        if (!box) return;

        const shift = activeShift();
        if (!shift) {
            box.innerHTML = '<div><div class="lbl">Смена</div><div class="val closed">Не открыта</div></div>' +
                '<button type="button" id="shift-action">Открыть смену</button>';
            box.querySelector('#shift-action').onclick = openShift;
            return;
        }

        const cash = (Number(shift.cashSales) || 0) + (Number(shift.cashIncome) || 0) -
            (Number(shift.cashExpenses) || 0);
        const card = (Number(shift.cardSales) || 0) + (Number(shift.cardIncome) || 0) -
            (Number(shift.cardExpenses) || 0);
        const checks = Number(shift.receipts) || 0;
        const cashierName = String(shift.cashier || '').trim();
        const shiftColor = (cash < 0 || card < 0) ? '#ff6b6b' : '#00ff88';
        box.innerHTML = '<div class="shift-info">' +
            '<div class="lbl">Смена открыта</div>' +
            (cashierName ? '<div class="shift-cashier">' + esc(cashierName) + '</div>' : '') +
            '<div class="shift-sum"><span>Наличные</span><b class="' + (cash < 0 ? 'neg' : '') + '">' + money(cash) + '</b></div>' +
            '<div class="shift-sum"><span>Карта</span><b class="' + (card < 0 ? 'neg' : '') + '">' + money(card) + '</b></div>' +
            '<div class="lbl shift-checks">Чеков: ' + checks + '</div></div>' +
            '<button type="button" id="shift-action">Закрыть смену</button>';
        box.querySelector('#shift-action').onclick = closeShift;
    }

    function showZReport(shift) {
        const dt = new Date(shift.closedAt || shift.openedAt);
        const when = isNaN(dt) ? '' : dt.toLocaleString('ru-RU');
        const checks = Number(shift.receipts) || 0;
        const total = (Number(shift.cashSales) || 0) + (Number(shift.cardSales) || 0);
        const avg = checks ? total / checks : 0;
        const diff = Number(shift.discrepancy) || 0;

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Z-отчёт</h3><button type="button" class="ops-close">✕</button></div>' +
            '<div class="receipt-meta">' + esc(when) + '</div>' +
            (shift.cashier ? '<div class="shift-report-row"><span>Смена</span><b>' + esc(shift.cashier) + '</b></div>' : '') +
            '<div class="shift-report-row"><span>Начало смены</span><b>' + money(shift.openingCash) + '</b></div>' +
            '<div class="shift-report-row"><span>Наличными</span><b>' + money(shift.cashSales) + '</b></div>' +
            '<div class="shift-report-row"><span>Картой</span><b>' + money(shift.cardSales) + '</b></div>' +
            '<div class="shift-report-row"><span>Всего продаж</span><b>' + money(total) + '</b></div>' +
            '<div class="shift-report-row"><span>Получено наличными</span><b>' + money(shift.cashIncome) + '</b></div>' +
            '<div class="shift-report-row"><span>Получено картой</span><b>' + money(shift.cardIncome) + '</b></div>' +
            '<div class="shift-report-row"><span>Расходы наличными</span><b>' + money(shift.cashExpenses) + '</b></div>' +
            '<div class="shift-report-row"><span>Расходы картой</span><b>' + money(shift.cardExpenses) + '</b></div>' +
            '<div class="shift-report-row"><span>Чеков</span><b>' + checks + '</b></div>' +
            '<div class="shift-report-row"><span>Средний чек</span><b>' + money(avg) + '</b></div>' +
            '<div class="shift-report-row"><span>Должно быть в кассе</span><b>' + money(shift.expectedCash) + '</b></div>' +
            '<div class="shift-report-row"><span>Фактически</span><b>' + money(shift.countedCash) + '</b></div>' +
            '<div class="shift-report-row"><span>' + (diff < 0 ? 'Недостача' : 'Излишек') + '</span><b style="color:' +
            (diff < 0 ? '#ff6b6b' : '#00ff88') + ';">' + money(Math.abs(diff)) + '</b></div>' +
            '<button type="button" class="ops-save" id="z-pdf" style="background:#12212a;color:#00e0ff;border:1px solid #00c2ff;margin-top:10px;">Сохранить PDF</button>' +
            '<button type="button" class="ops-save" id="z-close" style="margin-top:8px;">Закрыть</button>' +
            '</div>';
        document.body.appendChild(overlay);
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.querySelector('#z-close').onclick = function () { overlay.remove(); };
        const pdfBtn = overlay.querySelector('#z-pdf');
        if (pdfBtn) pdfBtn.onclick = function () { exportZReport(overlay, shift); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
    }


    async function exportZReport(overlay, shift) {
        try {
            if (!window.html2canvas || !window.jspdf) {
                window.alvAlert('Библиотеки для PDF не загружены', { title: 'PDF' });
                return;
            }
            const sheet = overlay.querySelector('.ops-sheet');
            if (!sheet) return;
            const canvas = await html2canvas(sheet, { backgroundColor: '#151515', scale: 2 });
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF('p', 'mm', 'a4');
            const w = 190;
            const h = Math.min(277, canvas.height * w / canvas.width);
            doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, w, h);
            const data = doc.output('datauristring');
            if (window.AndroidApp && window.AndroidApp.savePdfAndOpen) {
                window.AndroidApp.savePdfAndOpen(data);
            } else if (window.AndroidApp && window.AndroidApp.savePdf) {
                window.AndroidApp.savePdf(data.split(',')[1]);
            } else {
                window.alvAlert('Сохранение PDF доступно в приложении', { title: 'PDF' });
            }
        } catch (e) {
            try { statusDiv.innerText = '⚠️ PDF: ' + e.message; } catch (e2) {}
        }
    }

    function renderSupplierBlock() {
        const el = document.getElementById('ops-sup-val');
        const cell = document.getElementById('ops-sup-cell');
        if (!el) return;
        const debts = supplierDebts();
        let total = 0;
        Object.keys(debts).forEach(function (k) { total += debts[k]; });
        total = Math.round(total * 100) / 100;
        el.textContent = total > 0 ? money(total) : money(0);
        el.style.color = total > 0 ? '#ff6b6b' : '#00ff88';
        if (cell && !cell.dataset.bound) {
            cell.dataset.bound = '1';
            cell.onclick = openSupplierDebts;
        }
    }

    function monthProfit() {
        const now = new Date();
        let revenue = 0, opex = 0, cogs = 0;

        (typeof financeData !== 'undefined' ? financeData : []).forEach(function (r) {
            if (!r || r.voided || r.capital) return;
            const d = new Date(r.date || r.ts || 0);
            if (isNaN(d)) return;
            if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) return;

            const a = Number(r.amount) || 0;
            if (r.type === 'income') { revenue += a; return; }

            if (r.category === 'Возврат') { revenue -= a; return; }

            const cat = String(r.category || '');
            const purchase = r.bucket === 'materials' || cat === 'Склад' ||
                cat === 'Закупка товара' || cat === 'Закупка бара' || cat === 'Продукты';
            if (!purchase) opex += a;
        });

        try {
            if (window.WhCore) {
                WhCore.getOps().forEach(function (o) {
                    if (!o || o.status === 'voided' || o.type !== 'sale') return;
                    const d = new Date(o.ts);
                    if (isNaN(d) || d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) return;
                    cogs += Math.abs(Number(o.qty) || 0) * (Number(o.unitCost) || 0);
                });
            }
        } catch (e) {}

        return {
            income: revenue,
            expense: cogs + opex,
            profit: revenue - cogs - opex,
            cogs: cogs,
            opex: opex
        };
    }

    function cardBalance() {
        let b = 0;
        (typeof financeData !== 'undefined' ? financeData : []).forEach(function (r) {
            if (!r || r.voided || r.account !== 'card') return;
            b += (r.type === 'income' ? 1 : -1) * (Number(r.amount) || 0);
        });
        return Math.round(b * 100) / 100;
    }

    function renderCardBlock() {
        const el = document.getElementById('ops-card-val');
        if (!el) return;
        const b = cardBalance();
        el.textContent = money(b);
        el.style.color = b < 0 ? '#ff6b6b' : '#9fe8ff';
    }

    function renderProfitBlock() {
        const el = document.getElementById('ops-profit-val');
        if (!el) return;
        const p = monthProfit();
        el.textContent = money(p.profit);
        el.style.color = p.profit < 0 ? '#ff6b6b' : '#00ff88';
        el.title = 'выручка ' + money(p.income) + ' · себестоимость ' + money(p.cogs) + ' · расходы ' + money(p.opex);
    }

    function openTransferDialog() {
        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Касса и сейф</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            '<div class="ops-field"><label>Направление</label>' +
            '<select id="tr-dir"><option value="in">Из кассы в сейф</option>' +
            '<option value="out">Из сейфа в кассу</option></select></div>' +
            '<div class="ops-field"><label>Сумма</label>' +
            '<input type="number" id="tr-amount" inputmode="decimal" step="any" placeholder="0"></div>' +
            '<div class="ops-field"><label>Комментарий</label>' +
            '<input type="text" id="tr-note" placeholder="Необязательно"></div>' +
            '<button type="button" class="ops-save" id="tr-save">Перевести</button></div>';
        document.body.appendChild(overlay);

        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#tr-save').onclick = async function () {
            if (!activeShift()) {
                await window.alvAlert('Сначала откройте смену. Переводы без смены недоступны.', {
                    title: 'Смена не открыта', danger: true
                });
                return;
            }
            const dir = overlay.querySelector('#tr-dir').value === 'out' ? 'out' : 'in';
            const amount = parseFloat(String(overlay.querySelector('#tr-amount').value || '').replace(',', '.')) || 0;
            const note = String(overlay.querySelector('#tr-note').value || '').trim();
            if (!(amount > 0)) {
                try { statusDiv.innerText = '⚠️ Укажите сумму перевода'; } catch (e) {}
                return;
            }
            const list = loadTransfers();
            list.push({
                id: 'tr_' + Date.now(),
                ts: new Date().toISOString(),
                dir: dir,
                amount: amount,
                note: note,
                cashier: currentCashier()
            });
            saveTransfers(list);

            if (activeShift()) {
                recordShiftMovement(dir === 'in' ? 'expense' : 'income', 'cash', amount);
                renderShiftBlock();
            }

            overlay.remove();
            renderOperations();
            try { statusDiv.innerText = dir === 'in'
                ? '↔ В сейф: ' + money(amount)
                : '↔ Из сейфа: ' + money(amount); } catch (e) {}
        };
    }

    function cashBalance() {
        let b = 0;
        (typeof financeData !== 'undefined' ? financeData : []).forEach(function (r) {
            if (!r || r.voided) return;
            const acc = r.account || 'cash';
            if (acc !== 'cash') return;
            b += (r.type === 'income' ? 1 : -1) * (Number(r.amount) || 0);
        });
        loadTransfers().forEach(function (t) {
            b += (t.dir === 'in' ? -1 : 1) * (Number(t.amount) || 0);
        });
        return Math.round(b * 100) / 100;
    }

    function renderCashBlock() {
        const el = document.getElementById('ops-cash-val');
        if (!el) return;
        const b = cashBalance();
        el.textContent = money(b);
        el.style.color = b < 0 ? '#ff6b6b' : '#00ff88';
    }

    function renderSafeBlock() {
        const el = document.getElementById('ops-safe-val');
        if (!el) return;
        const b = safeBalance();
        el.textContent = money(b);
        el.style.color = b < 0 ? '#ff6b6b' : '#ffd54a';
    }

    function openSupplierDebts() {
        const debts = supplierDebts();
        const list = loadSuppliers();
        let total = 0;
        const rows = list.map(function (s) {
            const d = Math.round((debts[String(s.id)] || 0) * 100) / 100;
            if (!(d > 0)) return '';
            total += d;
            return '<div class="ops-row" style="cursor:default;">' +
                '<div class="ico">🏭</div>' +
                '<div class="main"><div class="title">' + esc(s.name) + '</div>' +
                '<div class="sub">долг поставщику</div></div>' +
                '<div class="amount" style="color:#ff6b6b;">' + money(d) + '</div>' +
                '<button type="button" class="ops-receipts" data-pay-sup="' + esc(s.id) + '" ' +
                    'style="width:auto;min-height:44px;padding:10px 12px;margin:0 0 0 6px;">Оплатить</button>' +
                '</div>';
        }).join('');

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Долги поставщикам</h3><button type="button" class="ops-close">✕</button></div>' +
            (total > 0 ? '<div class="receipt-meta">Всего долг: ' + money(total) + '</div>' : '') +
            (rows || '<div class="ops-empty">Долгов нет</div>') +
            '</div>';
        document.body.appendChild(overlay);
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelectorAll('[data-pay-sup]').forEach(function (btn) {
            btn.onclick = function () {
                openSupplierPayment(btn.getAttribute('data-pay-sup'), overlay);
            };
        });
    }

    async function openSupplierPayment(supplierId, parentOverlay) {
        if (!(await requireShift())) return;

        const sup = loadSuppliers().find(function (x) { return String(x.id) === String(supplierId); });
        if (!sup) return;
        const debt = Math.round((supplierDebts()[String(supplierId)] || 0) * 100) / 100;
        if (!(debt > 0)) return;

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Оплата долга</h3><button type="button" class="ops-close">✕</button></div>' +
            '<div class="receipt-meta">' + esc(sup.name) + ' · долг ' + money(debt) + '</div>' +
            '<div class="ops-field"><label>Сумма</label>' +
                '<input id="sup-pay-amount" type="number" inputmode="decimal" step="any" value="' + debt + '"></div>' +
            '<div class="ops-field"><label>Способ оплаты</label>' +
                '<select id="sup-pay-method">' +
                    '<option value="cash">Наличными</option>' +
                    '<option value="card">Картой</option>' +
                    '<option value="safe">Из сейфа</option>' +
                '</select></div>' +
            '<div class="ops-field"><label>Комментарий</label>' +
                '<input id="sup-pay-comment" type="text" placeholder="Необязательно"></div>' +
            '<button type="button" class="ops-save" id="sup-pay-save">Оплатить долг</button>' +
            '</div>';
        document.body.appendChild(overlay);

        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#sup-pay-save').onclick = function () {
            const amountEl = overlay.querySelector('#sup-pay-amount');
            const methodEl = overlay.querySelector('#sup-pay-method');
            const commentEl = overlay.querySelector('#sup-pay-comment');
            const amount = parseFloat(String(amountEl.value).replace(',', '.')) || 0;
            const method = methodEl.value || 'cash';
            const comment = String(commentEl.value || '').trim();

            if (!(amount > 0)) {
                window.alvAlert('Укажите сумму больше нуля.', { title: 'Оплата долга', danger: true });
                return;
            }
            if (amount > debt + 0.001) {
                window.alvAlert('Сумма больше долга: ' + money(debt), { title: 'Оплата долга', danger: true });
                return;
            }

            const cashier = currentCashier();
            try {
                addSupplierOp('payment', supplierId, amount,
                    'Оплата долга' + (comment ? ' · ' + comment : ''));
                addFinanceRecord('expense', 'Оплата поставщику', amount,
                    'Поставщик: ' + sup.name + (comment ? ' · ' + comment : '') +
                    (cashier ? ' · смена: ' + cashier : ''),
                    'materials', method);
                if (method !== 'safe') recordShiftMovement('expense', method, amount);

                renderSupplierBlock();
                renderShiftBlock();
                renderOperations();
                try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}

                overlay.remove();
                if (parentOverlay) parentOverlay.remove();
                try { statusDiv.innerText = '✅ Долг оплачен: ' + sup.name; } catch (e) {}
            } catch (e) {
                window.alvAlert('Ошибка оплаты: ' + e.message, { title: 'Оплата долга', danger: true });
            }
        };
    }

    function updateOpsButtons() {
        const hist = document.getElementById('ops-receipts');
        if (hist) {
            const receipts = loadReceipts();
            const total = receipts.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0);
            hist.innerHTML = '<span>История чеков</span><span class="ops-badge">' +
                money(total) + '<small>' + receipts.length + ' чек.</small></span>';
        }

        const tabs = document.getElementById('ops-tabs');
        if (tabs) {
            const count = loadTabs().filter(function (t) { return t.status === 'open'; }).length;
            tabs.innerHTML = '<span>Открытые столы</span><span class="ops-badge">' +
                count + '<small>' + (count === 1 ? 'стол' : 'столов') + '</small></span>';
        }
    }


    const MODE_KEY = 'app_mode';
    const MODE_LABELS = { foreman: 'Прораб', retail: 'Торговля', bar: 'Бар / кафе' };

    function getMode() {
        try { return localStorage.getItem(MODE_KEY) || ''; } catch (e) { return ''; }
    }

    function applyMode(mode) {
        mode = MODE_LABELS[mode] ? mode : 'retail';
        try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
        document.documentElement.setAttribute('data-app-mode', mode);

        // Each mode has its own cash register and finance data.
        try {
            financeData = JSON.parse(localStorage.getItem(getStorageKey('finance'))) || [];
            if (!Array.isArray(financeData)) financeData = [];
        } catch (e) { financeData = []; }
        try { if (typeof loadPriceMaterials === 'function') loadPriceMaterials(); } catch (e) {}

        // Прораб — как было. В Торговле пункт «Товары» скрыт:
        // склад открывается из «Операции → Купил». Бар — как было.
        let show;
        if (mode === 'foreman') {
            show = ['settings', 'smeta', 'finance', 'reminders', 'diary', 'warehouse', 'reports'];
        } else if (mode === 'retail') {
            show = ['settings', 'operations', 'finance'];
        } else {
            show = ['settings', 'operations', 'warehouse', 'finance'];
        }

        document.querySelectorAll('[data-op="sell"]').forEach(function (btn) {
            btn.style.display = mode === 'foreman' ? '' : 'none';
        });
        document.querySelectorAll('[data-op="incassation"]').forEach(function (btn) {
            btn.style.display = mode === 'foreman' ? 'none' : '';
        });

        document.querySelectorAll('.radial-btn[data-id]').forEach(function (btn) {
            const id = btn.getAttribute('data-id');
            btn.style.display = show.indexOf(id) !== -1 ? '' : 'none';
            const text = btn.querySelector('.text');
            if (!text) return;
            if (id === 'operations') text.textContent = mode === 'bar' ? 'Касса' : 'Операции';
            if (id === 'warehouse') text.textContent = mode === 'foreman' ? 'Склад' : 'Товары';
        });

        updateModeSetting();
        try { ensureClearBlock(); } catch (e) {}
        try { ensureHelpBlock(); } catch (e) {}
        try { ensureStaffBlock(); } catch (e) {}
    }

    function updateModeSetting() {
        const card = document.getElementById('ops-mode-card');
        if (!card) return;
        const mode = getMode() || 'retail';
        const val = card.querySelector('.val');
        if (val) val.textContent = MODE_LABELS[mode] || mode;
    }

    function ensureModeSetting() {
        const view = document.getElementById('view-settings');
        if (!view) return;
        if (document.getElementById('ops-mode-card')) {
            updateModeSetting();
            return;
        }
        const container = view.querySelector('.container') || view;
        const card = document.createElement('div');
        card.id = 'ops-mode-card';
        card.className = 'ops-mode-card';
        card.innerHTML = '<div><div class="lbl">Режим работы</div><div class="val">' +
            esc(MODE_LABELS[getMode()] || 'Не выбран') + '</div></div>' +
            '<button type="button" id="ops-mode-change">Сменить</button>';
        container.insertBefore(card, container.firstChild);
        card.querySelector('#ops-mode-change').onclick = function () { openModeChooser(false); };
    }

    const CLEAR_KEYS = ['warehouse', 'wh_ops', 'movements', 'finance',
        'retail_receipts', 'retail_open_tabs', 'retail_shifts',
        'suppliers', 'supplier_ops', 'safe_transfers'];

    async function clearModeData() {
        if (!(await requireOwner())) return;
        const mode = getMode() || 'retail';
        const label = MODE_LABELS[mode] || mode;

        if (!(await window.alvConfirm('Очистить режим «' + label + '»?\n\nУдалятся: склад, чеки, ' +
            'открытые столы, смены, деньги, поставщики и сейф.\nСправочник материалов останется.',
            { title: 'Очистка данных', ok: 'Очистить' }))) return;
        if (!(await window.alvConfirm('Точно удалить? Вернуть данные будет нельзя.\n\n' +
            'Смета, дневник, напоминания, фотоотчёты, настройки и лицензия останутся.', { title: 'Подтверждение', ok: 'Удалить' }))) return;

        CLEAR_KEYS.forEach(function (k) {
            try { localStorage.removeItem(getStorageKey(k)); } catch (e) {}
        });

        try { financeData = []; } catch (e) {}
        try { warehouseData = []; } catch (e) {}

        cashCart = [];
        mainCart = [];
        cashDiscount = 0;
        mainDiscount = 0;
        cashSavedReceipt = null;
        activeTabId = null;
        currentTable = null;

        try { renderShiftBlock(); } catch (e) {}
        try { if (typeof renderFinance === 'function') renderFinance(); } catch (e) {}
        try { if (typeof renderWarehouse === 'function') renderWarehouse(); } catch (e) {}
        try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}
        try { renderOperations(); } catch (e) {}
        try { renderCashCart(); } catch (e) {}
        try { setCashStatus('Данные режима «' + label + '» очищены'); } catch (e) {}
        try { statusDiv.innerText = '🧹 Режим «' + label + '» очищен'; } catch (e) {}
    }

    function openHelp() {
        const mode = getMode() || 'retail';
        const label = MODE_LABELS[mode] || mode;
        const steps = mode === 'foreman'
            ? ['Создайте объект и выберите его на главной.',
               'Смета — позиции и разделы, суммы считаются сами.',
               'Склад — приход, расход, инвентаризация, архив.',
               'Финансы — приход и расход, категории, баланс.',
               'Напоминания и дневник — что и когда сделано.']
            : ['Выберите объект — это ваша точка.',
               '«Операции» — купил, продал, оплатил, получил.',
               '«Касса» — чек, скидки по товарам, оплата и сдача.',
               mode === 'bar' ? '«Открытые столы» — отложить чек на стол.' : '«Товары» — склад и справочник.',
               '«Финансы» — выручка, расходы, прибыль.'];

        const overlay = document.createElement('div');
        overlay.className = 'ops-overlay';
        overlay.innerHTML = '<div class="ops-sheet">' +
            '<div class="ops-sheet-head"><h3>Помощь · ' + esc(label) + '</h3>' +
            '<button type="button" class="ops-close">✕</button></div>' +
            '<div style="font-size:13px;color:#b8c3cb;line-height:1.5;margin-bottom:10px;">Коротко, с чего начать:</div>' +
            steps.map(function (t, i) {
                return '<div style="display:flex;gap:10px;padding:10px 0;border-bottom:1px solid #1e262c;">' +
                    '<b style="color:#00c2ff;min-width:18px;">' + (i + 1) + '.</b>' +
                    '<span style="font-size:13px;color:#dfe8ee;line-height:1.45;">' + esc(t) + '</span></div>';
            }).join('') +
            '<div style="margin-top:14px;font-size:13px;color:#b8c3cb;line-height:1.5;">' +
            'Поддержка: сайт <b style="color:#00e0ff;">alvenima.ru</b><br>' +
            'Там же — политика конфиденциальности и обновления.</div>' +
            '<button type="button" class="ops-save" id="help-site" style="margin-top:12px;">Открыть сайт</button>' +
            '</div>';
        document.body.appendChild(overlay);
        overlay.querySelector('.ops-close').onclick = function () { overlay.remove(); };
        overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
        overlay.querySelector('#help-site').onclick = function () {
            if (window.AndroidApp && typeof window.AndroidApp.openAlvenimaSite === 'function') {
                window.AndroidApp.openAlvenimaSite();
                return;
            }
            try { window.open('https://alvenima.ru', '_blank'); }
            catch (e) { try { location.href = 'https://alvenima.ru'; } catch (e2) {} }
        };
    }

    async function addStaffMember() {
        if (!(await requireOwner())) return;
        const name = await window.alvPrompt('Имя сотрудника', '', { title: 'Новый сотрудник' });
        if (!name || !String(name).trim()) return;
        const pin = await window.alvPrompt('PIN должен содержать 4 цифры', '', { title: 'PIN для ' + String(name).trim() });
        const p = String(pin || '').trim();
        if (!/^\d{4}$/.test(p)) {
            await window.alvAlert('PIN должен содержать ровно 4 цифры.', { title: 'Неверный PIN', danger: true });
            return;
        }
        const list = loadStaff();
        const clean = String(name).trim();
        if (list.some(function (x) { return String(x.name).toLowerCase() === clean.toLowerCase(); })) {
            try { statusDiv.innerText = '⚠️ Такой сотрудник уже есть'; } catch (e) {}
            return;
        }
        list.push({ id: 'st_' + Date.now(), name: clean, pin: pinHash(p) });
        saveStaff(list);
        ensureStaffBlock();
    }

    async function removeStaffMember(id) {
        if (!(await requireOwner())) return;
        const list = loadStaff();
        const person = list.find(function (x) { return String(x.id) === String(id); });
        if (!person) return;
        if (!(await window.alvConfirm('Удалить сотрудника «' + person.name + '»?', { title: 'Сотрудники', ok: 'Удалить' }))) return;
        saveStaff(list.filter(function (x) { return String(x.id) !== String(id); }));
        ensureStaffBlock();
    }

    async function changeOwnerPin() {
        const cur = ownerHash();
        if (cur && !(await requireOwner())) return;

        const p1 = await window.alvPrompt('PIN должен содержать 4 цифры', '', { title: 'Новый PIN владельца' });
        if (p1 === null) return;
        const one = String(p1).trim();
        if (!/^\d{4}$/.test(one)) {
            await window.alvAlert('PIN должен содержать ровно 4 цифры.', { title: 'Ошибка', danger: true });
            return;
        }
        const p2 = await window.alvPrompt('Повторите PIN', '', { title: 'PIN владельца' });
        if (p2 === null) return;
        if (String(p2).trim() !== one) {
            await window.alvAlert('PIN не совпал. Попробуйте снова.', { title: 'Ошибка', danger: true });
            return;
        }
        saveOwnerHash(pinHash(one));
        ensureStaffBlock();
        await window.alvAlert('PIN владельца сохранён. Теперь добавлять и удалять сотрудников может только он.', { title: 'Готово' });
    }

    function ensureStaffBlock() {
        const view = document.getElementById('view-settings');
        if (!view) return;
        const old = document.getElementById('ops-staff-card');
        if (old) old.remove();

        const container = view.querySelector('.container') || view;
        const list = loadStaff();
        const card = document.createElement('div');
        card.id = 'ops-staff-card';
        card.style.cssText = 'margin:22px 0 8px;padding:14px 16px;border:1px solid #2e4a5a;' +
            'border-radius:12px;background:#0d1a20;';
        card.innerHTML = '<div style="font-size:12px;color:#9fe8ff;margin-bottom:10px;">' +
            'Сотрудники и PIN. Если список не пуст, смену можно открыть только с именем и PIN.</div>' +
            (list.length
                ? list.map(function (p) {
                    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;' +
                        'padding:8px 0;border-bottom:1px solid #16232b;">' +
                        '<span style="font-size:13px;color:#dfe8ee;">' + esc(p.name) + '</span>' +
                        '<button type="button" data-del-staff="' + esc(p.id) + '" style="border:1px solid #7a3030;' +
                        'background:#2a1414;color:#ff8a8a;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;">✕</button></div>';
                }).join('')
                : '<div style="font-size:12px;color:#7d8a94;margin-bottom:8px;">Пока никого нет</div>') +
            '<button type="button" id="ops-staff-add" style="width:100%;margin-top:10px;padding:11px;border-radius:10px;' +
            'border:1px solid #00c2ff;background:#0d2a33;color:#00e0ff;font-size:14px;font-weight:700;">' +
            '＋ Добавить сотрудника</button>' +
            '<div style="margin-top:14px;padding-top:12px;border-top:1px solid #16232b;">' +
            '<div style="font-size:12px;color:#9fe8ff;margin-bottom:8px;">PIN владельца: ' +
            (ownerHash() ? 'задан' : 'не задан') + '</div>' +
            '<button type="button" id="ops-owner-btn" style="width:100%;padding:11px;border-radius:10px;' +
            'border:1px solid #555;background:#1b1b21;color:#cfd8de;font-size:13px;font-weight:700;">' +
            (ownerHash() ? 'Сменить PIN владельца' : 'Задать PIN владельца') + '</button>' +
            '<div style="margin-top:12px;">' +
            '<div style="font-size:12px;color:#9fe8ff;margin-bottom:6px;">Имя владельца</div>' +
            '<div style="display:flex;gap:8px;">' +
            '<input id="ops-owner-name" type="text" value="' + esc(ownerName()) + '" placeholder="Напишите своё имя" ' +
            'style="flex:1;min-width:0;padding:10px;border-radius:10px;border:1px solid #2e4a5a;background:#0f1418;color:#fff;font-size:14px;">' +
            '<button type="button" id="ops-owner-name-save" style="padding:10px 14px;border-radius:10px;border:1px solid #00c2ff;' +
            'background:#0d2a33;color:#00e0ff;font-size:13px;font-weight:700;">Сохранить</button>' +
            '</div></div></div>';
        container.appendChild(card);
        card.querySelector('#ops-staff-add').onclick = addStaffMember;
        const ownerBtn = card.querySelector('#ops-owner-btn');
        if (ownerBtn) ownerBtn.onclick = changeOwnerPin;
        const nameBtn = card.querySelector('#ops-owner-name-save');
        if (nameBtn) nameBtn.onclick = function () {
            const inp = document.getElementById('ops-owner-name');
            saveOwnerName(inp ? inp.value : '');
            try { statusDiv.innerText = 'Имя владельца сохранено'; } catch (e) {}
        };
        card.querySelectorAll('[data-del-staff]').forEach(function (b) {
            b.onclick = function () { removeStaffMember(b.getAttribute('data-del-staff')); };
        });
    }

    function ensureHelpBlock() {
        const view = document.getElementById('view-settings');
        if (!view) return;
        const old = document.getElementById('ops-help-card');
        if (old) old.remove();

        const container = view.querySelector('.container') || view;
        const card = document.createElement('div');
        card.id = 'ops-help-card';
        card.style.cssText = 'margin:22px 0 8px;padding:14px 16px;border:1px solid #2e4a5a;' +
            'border-radius:12px;background:#0d1a20;';
        card.innerHTML = '<div style="font-size:12px;color:#9fe8ff;line-height:1.4;margin-bottom:10px;">' +
            'Короткая инструкция по текущему режиму и контакт поддержки.</div>' +
            '<button type="button" id="ops-help-btn" style="width:100%;padding:12px;border-radius:10px;' +
            'border:1px solid #00c2ff;background:#0d2a33;color:#00e0ff;font-size:14px;font-weight:700;">' +
            'Помощь и поддержка</button>';
        container.appendChild(card);
        card.querySelector('#ops-help-btn').onclick = openHelp;
    }

    function ensureClearBlock() {
        const view = document.getElementById('view-settings');
        if (!view) return;

        const old = document.getElementById('ops-clear-card');
        if (old) old.remove();

        const container = view.querySelector('.container') || view;
        const mode = getMode() || 'retail';
        const label = MODE_LABELS[mode] || mode;

        const card = document.createElement('div');
        card.id = 'ops-clear-card';
        card.style.cssText = 'margin:22px 0 8px;padding:14px 16px;border:1px solid #5a2a2a;' +
            'border-radius:12px;background:#1a1010;';
        card.innerHTML = '<div style="font-size:12px;color:#ff8a8a;line-height:1.4;margin-bottom:10px;">' +
            'Очистка режима «' + esc(label) + '»: склад, чеки, столы, смены, деньги, поставщики и сейф. ' +
            'Справочник материалов, смета, дневник и фотоотчёты останутся.</div>' +
            '<button type="button" id="ops-clear-btn" style="width:100%;padding:11px;border-radius:10px;' +
            'border:1px solid #7a3030;background:#2a1414;color:#ff8a8a;font-size:13px;font-weight:700;">' +
            'Очистить данные режима</button>';
        // Ставим сразу под заголовком «Настройки», чтобы кнопка была видна
        // без прокрутки длинного экрана.
        const title = container.querySelector('h2');
        if (title && title.parentNode === container && title.nextSibling) {
            container.insertBefore(card, title.nextSibling);
        } else {
            container.appendChild(card);
        }
        card.querySelector('#ops-clear-btn').onclick = clearModeData;
    }


    let voiceModelReady = false;


    let modelDownloadStarted = false;
    let modelGapDismissed = false;
    let modelLoadStartedAt = Date.now();
    let modelLastActivityAt = Date.now();

    function isModelLoadingNow() {
        try {
            return !!(window.AndroidApp && window.AndroidApp.isModelLoading && window.AndroidApp.isModelLoading());
        } catch (e) {
            return false;
        }
    }

    function hideModelGap() {
        const el = document.getElementById('model-gap-overlay');
        if (el) el.remove();
    }

    function showModelGap() {
        if (modelGapDismissed) return;
        if (document.getElementById('model-gap-overlay')) return;
        if (document.getElementById('model-prompt')) return;
        if (document.getElementById('mode-overlay')) return;

        const overlay = document.createElement('div');
        overlay.id = 'model-gap-overlay';
        overlay.className = 'model-gap-overlay';
        overlay.innerHTML = '<div class="model-gap-card">' +
            '<div class="model-gap-title">Голосовая модель не загрузилась</div>' +
            '<div class="model-gap-text">Проверьте подключение к интернету.<br>' +
            'Скачать голосовую модель можно в настройках приложения.</div>' +
            '<button type="button" class="model-gap-btn retry" id="model-gap-retry">Попробовать ещё раз</button>' +
            '<button type="button" class="model-gap-btn later" id="model-gap-later">Скачать позже</button>' +
            '</div>';
        document.body.appendChild(overlay);

        overlay.querySelector('#model-gap-retry').onclick = function () {
            hideModelGap();
            try {
                if (window.AndroidApp && window.AndroidApp.downloadComponent) {
                    modelDownloadStarted = true;
                    modelLastActivityAt = Date.now();
                    window.AndroidApp.downloadComponent('vosk-ru');
                } else if (window.AndroidApp && window.AndroidApp.preloadModel) {
                    modelLoadStartedAt = Date.now();
                    window.AndroidApp.preloadModel();
                }
            } catch (e) {}
        };

        overlay.querySelector('#model-gap-later').onclick = function () {
            modelGapDismissed = true;
            hideModelGap();
            if (!getMode()) openModeChooser(true);
        };
    }

    function checkModelGap() {
        if (voiceModelReady || getMode() || modelGapDismissed) return;
        if (document.getElementById('model-gap-overlay')) return;

        const loading = isModelLoadingNow();
        const now = Date.now();

        if (modelDownloadStarted) {
            if (now - modelLastActivityAt > 45000) {
                modelDownloadStarted = false;
                showModelGap();
            }
            return;
        }

        if (loading) {
            if (now - modelLoadStartedAt > 45000) showModelGap();
            return;
        }

        showModelGap();
    }

    function showModeAfterSplash(force) {
        if (getMode()) return;

        const splash = document.getElementById('view-splash');
        const splashGone = !splash || splash.style.display === 'none' || splash.classList.contains('fade-out');

        if (force || (voiceModelReady && splashGone)) {
            openModeChooser(true);
            return;
        }
        if (voiceModelReady && !splashGone) {
            setTimeout(showModeAfterSplash, 300);
        }
    }

    function openModeChooser(isFirst) {
        const old = document.getElementById('mode-overlay');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'mode-overlay';
        overlay.className = 'mode-overlay';
        overlay.innerHTML = '<div class="mode-logo">ALVENIMA</div>' +
            '<div class="mode-sub">Выберите режим работы</div>' +
            '<div class="mode-cards">' +
            '<button type="button" class="mode-card" data-mode="foreman"><span class="ico">🏗</span><span><span class="t">Прораб</span><span class="d">Сметы, объекты, склад, финансы, дневник и фотоотчёты</span></span></button>' +
            '<button type="button" class="mode-card" data-mode="retail"><span class="ico">🛒</span><span><span class="t">Торговля</span><span class="d">Касса, товары, чеки, смены и финансы</span></span></button>' +
            '<button type="button" class="mode-card" data-mode="bar"><span class="ico">🍺</span><span><span class="t">Бар / кафе</span><span class="d">Касса, открытые столы, чеки, смены и склад</span></span></button>' +
            '</div>' +
            '<div class="mode-note"><b>Вы не привязаны к этому выбору.</b><br>' +
            'Режим можно поменять в любой момент в Настройках — там есть раздел «Режим работы».<br>' +
            'Данные при смене режима не удаляются.</div>';
        document.body.appendChild(overlay);

        overlay.querySelectorAll('[data-mode]').forEach(function (btn) {
            btn.onclick = function () {
                const mode = btn.getAttribute('data-mode');
                applyMode(mode);
                overlay.remove();
                if (mode === 'foreman') switchView('home');
                else if (typeof currentObject !== 'undefined' && currentObject) switchView('operations');
            };
        });

    }

    function renderOperations() {
        ensureStyle();
        ensureScreen();
        renderShiftBlock();

        const s = WhCore.summary();
        const set = function (id, v) { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('ops-stock', money(s.stockCost));
        set('ops-sale', money(s.salesRevenue));
        set('ops-total', money(s.planTotal));
        const total = document.getElementById('ops-total');
        if (total) {
            total.style.color = s.planTotal >= 0 ? '#ffd54a' : '#ff6b6b';
        }

        updateOpsButtons();
        renderSupplierBlock();
        renderCashBlock();
        renderCardBlock();
        renderSafeBlock();
        renderProfitBlock();

        renderFeed();
    }


    function ensureWarehouseProfit() {
        const buy = document.getElementById('wh-buy-price');
        if (!buy) return;

        let sale = document.getElementById('wh-price');
        if (!sale) {
            const buyWrap = buy.closest('.input-wrapper');
            if (buyWrap) {
                const wrap = document.createElement('div');
                wrap.className = 'input-wrapper';
                wrap.innerHTML = '<input type="text" inputmode="decimal" id="wh-price" placeholder=" ">' +
                    '<label>Цена продажи 0 (<span class="cur-symbol">₽</span>)</label>';
                buyWrap.parentNode.insertBefore(wrap, buyWrap.nextSibling);
                sale = document.getElementById('wh-price');
            }
        }
        if (!sale) return;

        let preview = document.getElementById('wh-profit-preview');
        if (!preview) {
            preview = document.createElement('div');
            preview.id = 'wh-profit-preview';
            preview.className = 'ops-profit';
            const saleWrap = sale.closest('.input-wrapper');
            if (saleWrap) saleWrap.parentNode.insertBefore(preview, saleWrap.nextSibling);
            else return;
        }

        const update = function () {
            const qtyEl = document.getElementById('wh-qty');
            const qty = qtyEl ? (parseFloat(String(qtyEl.value).replace(',', '.')) || 0) : 0;
            const b = parseFloat(String(buy.value).replace(',', '.')) || 0;
            const s = parseFloat(String(sale.value).replace(',', '.')) || 0;

            if (!(qty > 0) || !(b > 0) || !(s > 0)) {
                preview.classList.remove('show');
                return;
            }

            const cost = qty * b;
            const revenue = qty * s;
            const profit = revenue - cost;
            preview.classList.add('show');
            preview.innerHTML =
                '<div class="cell"><div class="lbl">Закупка</div><div class="val buy">' + money(cost) + '</div></div>' +
                '<div class="cell"><div class="lbl">Продажа</div><div class="val sell">' + money(revenue) + '</div></div>' +
                '<div class="cell"><div class="lbl">Прибыль</div><div class="val profit' + (profit < 0 ? ' bad' : '') + '">' +
                money(profit) + '</div></div>';
        };

        if (preview.dataset.bound !== '1') {
            preview.dataset.bound = '1';
            ['wh-qty', 'wh-buy-price', 'wh-price'].forEach(function (id) {
                const el = document.getElementById(id);
                if (el) el.addEventListener('input', update);
            });
        }
        update();
    }

    // Встраиваем экран и кнопку в меню
    ensureStyle();
    ensureScreen();
    addMenuButton();

    const previousModelLoaded = window.onModelLoaded;
    window.onModelLoaded = function () {
        if (typeof previousModelLoaded === 'function') previousModelLoaded.apply(this, arguments);
        voiceModelReady = true;
        modelLastActivityAt = Date.now();
        hideModelGap();
        setTimeout(showModeAfterSplash, 250);
    };

    const previousProgress = window.onComponentProgress;
    window.onComponentProgress = function (id, percent) {
        if (typeof previousProgress === 'function') previousProgress.apply(this, arguments);
        if (id === 'vosk-ru') {
            modelDownloadStarted = true;
            modelLastActivityAt = Date.now();
            hideModelGap();
        }
    };

    const previousComponentState = window.onComponentState;
    window.onComponentState = function (id, state, error) {
        if (typeof previousComponentState === 'function') previousComponentState.apply(this, arguments);
        if (id !== 'vosk-ru') return;

        if (state === 'downloading' || state === 'unpacking' || state === 'installed') {
            modelDownloadStarted = true;
            modelLastActivityAt = Date.now();
            hideModelGap();
            return;
        }

        if (state === 'error') {
            modelDownloadStarted = false;
            modelLastActivityAt = 0;
            showModelGap();
        }
    };

    if (getMode()) applyMode(getMode());

    const previousSwitch = window.switchView;
    if (typeof previousSwitch === 'function') {
        window.switchView = function (id) {
            if (id === 'settings' && ownerHash()) {
                requireOwner().then(function (ok) {
                    if (ok) previousSwitch.call(window, 'settings');
                });
                return;
            }
            const result = previousSwitch.apply(this, arguments);
            if (id === 'operations') setTimeout(renderOperations, 0);
            if (id === 'catalog') setTimeout(renderCatalog, 0);
            if (id === 'cash') setTimeout(renderCash, 0);
            if (id === 'receipts') setTimeout(renderReceipts, 0);
            if (id === 'tabs') setTimeout(renderTabs, 0);
            if (id === 'shifts') setTimeout(renderShifts, 0);
            if (id === 'settings') {
                setTimeout(ensureReceiptHeaderSetting, 0);
                setTimeout(ensureModeSetting, 0);
                setTimeout(ensureClearBlock, 0);
                setTimeout(ensureHelpBlock, 0);
                setTimeout(ensureStaffBlock, 0);
            }
            if (id === 'warehouse') setTimeout(ensureWarehouseProfit, 0);

            return result;
        };
    }

    document.addEventListener('DOMContentLoaded', function () {
        addMenuButton();
        ensureScreen();
        ensureReceiptHeaderSetting();
        ensureModeSetting();
        ensureClearBlock();
        ensureHelpBlock();
        ensureStaffBlock();
        ensureWarehouseProfit();
        const savedMode = getMode();
        if (savedMode) applyMode(savedMode);

        try {
            if (window.AndroidApp && window.AndroidApp.isModelReady && window.AndroidApp.isModelReady()) {
                voiceModelReady = true;
                setTimeout(showModeAfterSplash, 500);
            }
        } catch (e) {}

        setTimeout(checkModelGap, 8000);
        setInterval(checkModelGap, 5000);
    });
    setInterval(ensureWarehouseProfit, 2000);

    window.renderOperations = renderOperations;
    window.renderCash = renderCash;
    window.renderReceipts = renderReceipts;
    window.renderTabs = renderTabs;
})();
