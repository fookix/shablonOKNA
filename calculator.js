/* ==========================================================================
   calculator.js — калькулятор окон ПВХ и остекления балконов/лоджий.
   Полностью независим от script.js главной страницы (никаких общих
   переменных) — специально, чтобы не задевать хрупкую логику слайдеров
   на главной. Vanilla JS, без зависимостей.
   ========================================================================== */
(function () {
  'use strict';

  const RUB = new Intl.NumberFormat('ru-RU');
  function money(n) { return RUB.format(Math.round(n)) + ' ₽'; }

  /* ------------------------------------------------------------------------
     ИКОНКИ (инлайн SVG, тонкая линия currentColor — тот же язык, что и
     в основном style.css: rect/path со stroke-width 1.6-1.8)
     ------------------------------------------------------------------------ */
  const ICON = {
    checkTiny: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M4 12L9 17L20 6" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',

    winStandard: '<svg width="52" height="46" viewBox="0 0 52 46" fill="none"><rect x="3" y="3" width="46" height="40" rx="2" stroke="currentColor" stroke-width="2"/><path d="M26 3V43" stroke="currentColor" stroke-width="2"/><path d="M8 8L20 20M44 8L32 20" stroke="currentColor" stroke-width="1.2" opacity=".45"/></svg>',
    winTriple: '<svg width="60" height="42" viewBox="0 0 60 42" fill="none"><rect x="3" y="3" width="54" height="36" rx="2" stroke="currentColor" stroke-width="2"/><path d="M21 3V39M39 3V39" stroke="currentColor" stroke-width="2"/><path d="M7 7L16 16M53 7L44 16" stroke="currentColor" stroke-width="1.2" opacity=".45"/></svg>',
    winBalcony: '<svg width="46" height="52" viewBox="0 0 46 52" fill="none"><rect x="3" y="3" width="40" height="19" rx="1.6" stroke="currentColor" stroke-width="2"/><path d="M23 3V22" stroke="currentColor" stroke-width="2"/><rect x="3" y="22" width="40" height="27" rx="1.6" stroke="currentColor" stroke-width="2"/><path d="M23 22V49" stroke="currentColor" stroke-width="2"/><circle cx="19" cy="36" r="1.6" fill="currentColor"/></svg>',

    profileGeneric: '<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect x="3" y="3" width="34" height="34" rx="2" stroke="currentColor" stroke-width="1.8"/><rect x="9" y="9" width="22" height="22" rx="1" stroke="currentColor" stroke-width="1.4" opacity=".6"/></svg>',

    balconyKind: '<svg width="46" height="42" viewBox="0 0 46 42" fill="none"><path d="M3 39V15L23 3L43 15V39" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 39V22H33V39" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 18H33" stroke="currentColor" stroke-width="1.6"/></svg>',
    loggiaKind: '<svg width="46" height="42" viewBox="0 0 46 42" fill="none"><rect x="3" y="3" width="40" height="36" rx="1.6" stroke="currentColor" stroke-width="1.8"/><path d="M10 39V15H36V39" stroke="currentColor" stroke-width="1.8"/><path d="M10 11H36" stroke="currentColor" stroke-width="1.6"/></svg>',

    glassCold: '<svg width="52" height="38" viewBox="0 0 52 38" fill="none"><rect x="3" y="3" width="46" height="32" rx="1.6" stroke="currentColor" stroke-width="1.8"/><path d="M12 3V35M21 3V35M30 3V35M39 3V35" stroke="currentColor" stroke-width="1.2" opacity=".6"/></svg>',
    glassSliding: '<svg width="52" height="38" viewBox="0 0 52 38" fill="none"><rect x="3" y="3" width="46" height="32" rx="1.6" stroke="currentColor" stroke-width="1.8"/><path d="M17.5 3V35M34.5 3V35" stroke="currentColor" stroke-width="1.2" opacity=".6"/><path d="M6 19H15M11 15L6 19L11 23" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><path d="M46 19H37M41 15L46 19L41 23" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/></svg>',
    glassWarm: '<svg width="52" height="38" viewBox="0 0 52 38" fill="none"><rect x="3" y="3" width="46" height="32" rx="1.6" stroke="currentColor" stroke-width="1.8"/><path d="M26 3V35" stroke="currentColor" stroke-width="2.2"/></svg>',
  };

  /* ------------------------------------------------------------------------
     ДАННЫЕ: ОКНА ПВХ
     ------------------------------------------------------------------------ */
  const WINDOW_TYPES = [
    { id: 'standard', title: 'Стандартное окно', meta: '2 створки · типовой размер 1300×1400 мм', width: 1300, height: 1400, icon: ICON.winStandard },
    { id: 'triple', title: 'Трёхстворчатое окно', meta: '3 створки · типовой размер 2100×1400 мм', width: 2100, height: 1400, icon: ICON.winTriple },
    { id: 'balcony', title: 'Балконный блок', meta: 'Окно + дверь · типовой размер 2100×2200 мм', width: 2100, height: 2200, icon: ICON.winBalcony },
  ];

  const WINDOW_PROFILES = [
    { id: 'econom', title: 'Exprof-ProWin', meta: '58 мм рама · 3 камеры · фурнитура Fornax', pricePerM2: 5900, chambers: 3 },
    { id: 'practica', title: 'Exprof-Practica', meta: '58 мм рама · 3 камеры · фурнитура Vorne', pricePerM2: 6400, chambers: 3, badge: 'Часто выбирают' },
    { id: 'kbe', title: 'KBE Expert', meta: '70 мм рама · 5 камер · фурнитура Vorne', pricePerM2: 7800, chambers: 5 },
    { id: 'rehau', title: 'REHAU Grazio', meta: '70 мм рама · 5 камер · фурнитура Vorne', pricePerM2: 9200, chambers: 5, badge: 'Премиум' },
  ];

  const WINDOW_OPTION_GROUPS = [
    {
      title: 'Комплектация и отделка',
      options: [
        { id: 'sill', title: 'Откосы и подоконник', desc: 'Откосы свыше 270 мм, подоконник шириной до 600 мм', price: 2100 },
        { id: 'net', title: 'Москитная сетка', desc: 'На каждую открывающуюся створку', price: 1500, free: true },
        { id: 'valve', title: 'Приточный клапан', desc: 'Постоянный приток свежего воздуха без открывания окна', price: 1500 },
        { id: 'fridge', title: 'Пластиковый «холодильник»', desc: 'Короб на балконе с отделкой изнутри', price: 15000 },
      ],
    },
    {
      title: 'Безопасность и удобство',
      options: [
        { id: 'limiter', title: 'Ограничитель открывания «гребёнка»', desc: 'Фиксирует створку в приоткрытом положении', price: 300 },
        { id: 'microvent', title: 'Многоступенчатое микропроветривание', desc: 'Плавная регулировка притока воздуха ручкой', price: 1000 },
        { id: 'childlock', title: 'Детский замок с ключом', desc: 'Блокирует открывание створки без ключа', price: 1000 },
        { id: 'antiburglar', title: 'Противовзломная фурнитура', desc: 'Дополнительные запорные цапфы по периметру створки', price: 3500 },
      ],
    },
    {
      title: 'Тепло, звук и свет',
      options: [
        { id: 'energy', title: 'Энергосберегающий стеклопакет', desc: 'i-стекло с напылением — теплее в среднем на 20%', price: 700 },
        { id: 'noise', title: 'Шумоизоляционное окно', desc: 'Наружное стекло 6 мм вместо стандартного 4 мм', price: 2000 },
        { id: 'tinted', title: 'Тонированный стеклопакет', desc: 'Снижает нагрев летом и защищает от посторонних глаз', price: 5600 },
      ],
    },
    {
      title: 'Дополнительные створки',
      options: [
        { id: 'sash_turn', title: 'Доп. поворотная створка', desc: 'Ещё одна открывающаяся секция', priceByChamber: { 3: 4000, 5: 6900 } },
        { id: 'sash_turntilt', title: 'Доп. поворотно-откидная створка', desc: 'Открывается и откидывается для проветривания', priceByChamber: { 3: 5400, 5: 8300 } },
        { id: 'sash_double', title: 'Две открывающиеся створки', desc: 'Штульповое соединение, без центральной стойки', priceByChamber: { 3: 7800, 5: 12100 } },
      ],
    },
  ];

  /* ------------------------------------------------------------------------
     ДАННЫЕ: БАЛКОНЫ И ЛОДЖИИ
     ------------------------------------------------------------------------ */
  const BALCONY_KINDS = [
    { id: 'balcony', title: 'Балкон', meta: 'Выступает за фасад — чаще нужна боковая стена', defaultSides: 1, icon: ICON.balconyKind },
    { id: 'loggia', title: 'Лоджия', meta: 'Утоплена в стену — боковины обычно не нужны', defaultSides: 0, icon: ICON.loggiaKind },
  ];

  const BALCONY_TYPES = [
    { id: 'cold_alu', title: 'Холодное, алюминий', meta: 'Раздвижной или поворотный алюминиевый профиль', pricePerMeter: 8900, icon: ICON.glassCold },
    { id: 'sliding', title: 'Панорамное раздвижное', meta: 'Безрамное остекление, узкие направляющие', pricePerMeter: 13200, icon: ICON.glassSliding, badge: 'Вид без преград' },
    { id: 'warm_kbe', title: 'Тёплое ПВХ, KBE', meta: '5 камер — подходит для жилой зоны', pricePerMeter: 15400, icon: ICON.glassWarm },
    { id: 'warm_rehau', title: 'Тёплое ПВХ, REHAU', meta: '5 камер, панорамные секции', pricePerMeter: 18900, icon: ICON.glassWarm, badge: 'Премиум' },
  ];

  const BALCONY_SIDE_WALL_PRICE = 4700;

  const BALCONY_OPTION_GROUPS = [
    {
      title: 'Отделка (за пог. м)',
      options: [
        { id: 'ext_finish', title: 'Наружная отделка', desc: 'Профлист или сайдинг по периметру', price: 3200, perMeter: true },
        { id: 'int_finish', title: 'Внутренняя отделка вагонкой', desc: 'Евровагонка, вскрыта лаком или пропиткой', price: 2800, perMeter: true },
        { id: 'ceiling_finish', title: 'Обшивка потолка', desc: 'Панель в цвет стен или контрастная', price: 1200, perMeter: true },
      ],
    },
    {
      title: 'Утепление',
      options: [
        { id: 'floor_insulation', title: 'Утепление пола', desc: 'Пеноплекс и лаги, за пог. м', price: 1800, perMeter: true },
        { id: 'wall_insulation', title: 'Утепление стен и потолка', desc: 'Пеноплекс с пароизоляцией, за пог. м', price: 2500, perMeter: true },
        { id: 'warm_floor', title: 'Тёплый пол электрический', desc: 'Кабельный, с терморегулятором', price: 6500, perMeter: false },
      ],
    },
    {
      title: 'Дополнительно',
      options: [
        { id: 'roof', title: 'Крыша', desc: 'Для балкона/лоджии верхнего этажа, за пог. м', price: 4500, perMeter: true },
        { id: 'parapet', title: 'Парапет из сэндвич-панелей', desc: 'Замена кирпичного или бетонного ограждения, за пог. м', price: 3000, perMeter: true },
        { id: 'electrics', title: 'Электрика', desc: 'Розетка и светильник с выводом кабеля', price: 3500, perMeter: false },
        { id: 'wardrobe', title: 'Встроенный шкаф', desc: 'По размеру ниши, с полками и дверьми', price: 14000, perMeter: false },
      ],
    },
  ];

  /* ------------------------------------------------------------------------
     СОСТОЯНИЕ
     ------------------------------------------------------------------------ */
  const state = {
    activeTab: 'windows',
    windows: {
      typeId: 'standard',
      profileId: 'practica',
      width: WINDOW_TYPES[0].width,
      height: WINDOW_TYPES[0].height,
      qty: 1,
      options: new Set(['net']), // москитная сетка включена по умолчанию — она "в подарок"
    },
    balcony: {
      kindId: 'balcony',
      typeId: 'cold_alu',
      length: 3,
      sides: 1,
      options: new Set(),
    },
  };

  /* ------------------------------------------------------------------------
     ОБЩИЕ УТИЛИТЫ ОТРИСОВКИ
     ------------------------------------------------------------------------ */
  function el(html) {
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    return wrap.firstElementChild;
  }

  // Карточка радио-выбора (тип конструкции / профиль)
  function renderCardGroup(container, items, selectedId, priceLabel, onSelect) {
    container.innerHTML = '';
    items.forEach((item) => {
      const isSelected = item.id === selectedId;
      const card = el(`
        <button type="button" class="calc-card${isSelected ? ' is-selected' : ''}" data-id="${item.id}" role="radio" aria-checked="${isSelected}">
          ${item.badge ? `<span class="calc-card__badge">${item.badge}</span>` : ''}
          <span class="calc-card__check" aria-hidden="true">${ICON.checkTiny}</span>
          <span class="calc-card__icon" aria-hidden="true">${item.icon || ICON.profileGeneric}</span>
          <span class="calc-card__title">${item.title}</span>
          <span class="calc-card__meta">${item.meta}</span>
          ${priceLabel ? `<span class="calc-card__price">${priceLabel(item)}</span>` : ''}
        </button>
      `);
      card.addEventListener('click', () => onSelect(item));
      container.appendChild(card);
    });
  }

  // Группы чекбоксов с ценой
  function renderOptionGroups(container, groups, selectedSet, priceFn, onToggle) {
    container.innerHTML = '';
    groups.forEach((group) => {
      const groupEl = el(`
        <div class="calc-option-group">
          <div class="calc-option-group__title">${group.title}</div>
          <div class="calc-options"></div>
        </div>
      `);
      const optionsEl = groupEl.querySelector('.calc-options');

      group.options.forEach((opt) => {
        const checked = selectedSet.has(opt.id);
        const price = priceFn(opt);
        const isFree = !!opt.free;
        const priceHtml = isFree
          ? `<span class="calc-option__price calc-option__price--free">Бесплатно<span class="calc-option__price-old">${money(price)}</span></span>`
          : `<span class="calc-option__price">+ ${money(price)}${opt.perMeter ? '<span class="calc-option__price-old">за пог. м</span>' : ''}</span>`;

        const row = el(`
          <label class="calc-option${checked ? ' is-checked' : ''}${isFree ? ' is-locked' : ''}" data-id="${opt.id}">
            <span class="calc-option__box" aria-hidden="true">${ICON.checkTiny}</span>
            <span class="calc-option__body">
              <span class="calc-option__title">${opt.title}</span>
              <span class="calc-option__desc">${opt.desc}</span>
              ${isFree ? '<span class="calc-option__gift">Дарим при заказе</span>' : ''}
            </span>
            ${priceHtml}
          </label>
        `);

        if (isFree) {
          // Москитная сетка уже включена в стоимость окна и не снимается —
          // это часть офера "москитные сетки в подарок" с главной страницы.
          row.setAttribute('aria-disabled', 'true');
        } else {
          row.addEventListener('click', () => onToggle(opt));
        }
        optionsEl.appendChild(row);
      });

      container.appendChild(groupEl);
    });
  }

  /* ------------------------------------------------------------------------
     РАСЧЁТ: ОКНА ПВХ
     ------------------------------------------------------------------------ */
  function getWindowOptionPrice(opt) {
    if (opt.priceByChamber) {
      const profile = WINDOW_PROFILES.find((p) => p.id === state.windows.profileId);
      const chambers = profile ? profile.chambers : 3;
      return opt.priceByChamber[chambers] || 0;
    }
    return opt.price;
  }

  function computeWindowTotal() {
    const s = state.windows;
    const profile = WINDOW_PROFILES.find((p) => p.id === s.profileId);
    const areaM2 = Math.max(0, (s.width / 1000) * (s.height / 1000));
    const basePerUnit = areaM2 * (profile ? profile.pricePerM2 : 0);
    const baseTotal = basePerUnit * s.qty;

    const lines = [
      { label: `${WINDOW_TYPES.find((t) => t.id === s.typeId)?.title || 'Окно'} × ${s.qty} шт (${profile ? profile.title : ''})`, value: baseTotal, isBase: true },
    ];

    let optionsTotal = 0;
    WINDOW_OPTION_GROUPS.forEach((group) => {
      group.options.forEach((opt) => {
        if (!s.options.has(opt.id)) return;
        if (opt.free) { lines.push({ label: opt.title, value: 0, freeTag: true }); return; }
        const unitPrice = getWindowOptionPrice(opt);
        const lineTotal = unitPrice * s.qty;
        optionsTotal += lineTotal;
        lines.push({ label: `${opt.title} × ${s.qty}`, value: lineTotal });
      });
    });

    return { total: baseTotal + optionsTotal, lines, areaM2 };
  }

  /* ------------------------------------------------------------------------
     РАСЧЁТ: БАЛКОНЫ И ЛОДЖИИ
     ------------------------------------------------------------------------ */
  function computeBalconyTotal() {
    const s = state.balcony;
    const type = BALCONY_TYPES.find((t) => t.id === s.typeId);
    const length = Math.max(0, s.length);
    const glassTotal = length * (type ? type.pricePerMeter : 0);
    const sidesTotal = s.sides * BALCONY_SIDE_WALL_PRICE;

    const lines = [
      { label: `Остекление «${type ? type.title : ''}», ${length} пог. м`, value: glassTotal, isBase: true },
    ];
    if (s.sides > 0) {
      lines.push({ label: `Глухая боковая стена × ${s.sides}`, value: sidesTotal, isBase: true });
    }

    let optionsTotal = 0;
    BALCONY_OPTION_GROUPS.forEach((group) => {
      group.options.forEach((opt) => {
        if (!s.options.has(opt.id)) return;
        const lineTotal = opt.perMeter ? opt.price * length : opt.price;
        optionsTotal += lineTotal;
        lines.push({ label: opt.perMeter ? `${opt.title}, ${length} пог. м` : opt.title, value: lineTotal });
      });
    });

    return { total: glassTotal + sidesTotal + optionsTotal, lines };
  }

  /* ------------------------------------------------------------------------
     ОБНОВЛЕНИЕ СВОДНОЙ ПАНЕЛИ
     ------------------------------------------------------------------------ */
  const totalEl = document.getElementById('calcTotal');
  const mobileTotalEl = document.getElementById('calcMobileTotal');
  const linesEl = document.getElementById('calcSummaryLines');
  let lastTotal = null;
  let flashTimer = null;

  function updateSummary() {
    const result = state.activeTab === 'windows' ? computeWindowTotal() : computeBalconyTotal();

    linesEl.innerHTML = '';
    result.lines.forEach((line) => {
      const row = el(`
        <li class="calc-summary__line${line.isBase ? ' calc-summary__line--base' : ''}">
          <span class="calc-summary__line-label">${line.label}</span>
          <span class="calc-summary__line-value">${line.freeTag ? 'В подарок' : money(line.value)}</span>
        </li>
      `);
      linesEl.appendChild(row);
    });

    const totalText = money(result.total);
    totalEl.textContent = totalText;
    mobileTotalEl.textContent = totalText;

    if (lastTotal !== null && lastTotal !== result.total) {
      totalEl.classList.add('is-updating');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => totalEl.classList.remove('is-updating'), 260);
    }
    lastTotal = result.total;
  }

  /* ------------------------------------------------------------------------
     ВКЛАДКИ
     ------------------------------------------------------------------------ */
  function initTabs() {
    const tabsWrap = document.getElementById('calcTabs');
    const indicator = document.getElementById('calcTabsIndicator');
    const buttons = tabsWrap.querySelectorAll('.calc-tabs__btn');
    const panels = { windows: document.getElementById('panelWindows'), balcony: document.getElementById('panelBalcony') };

    function moveIndicator(btn) {
      indicator.style.width = btn.offsetWidth + 'px';
      indicator.style.transform = `translateX(${btn.offsetLeft - 5}px)`;
    }

    function activate(tabId) {
      state.activeTab = tabId;
      buttons.forEach((btn) => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
        if (active) moveIndicator(btn);
      });
      Object.keys(panels).forEach((key) => {
        panels[key].hidden = key !== tabId;
        panels[key].classList.toggle('is-active', key === tabId);
      });
      updateSummary();
    }

    buttons.forEach((btn) => btn.addEventListener('click', () => activate(btn.dataset.tab)));
    window.addEventListener('resize', () => {
      const activeBtn = tabsWrap.querySelector('.calc-tabs__btn.is-active');
      if (activeBtn) moveIndicator(activeBtn);
    });

    // Первичная позиция индикатора — после раскладки шрифтов/грид
    requestAnimationFrame(() => activate(state.activeTab));
  }

  /* ------------------------------------------------------------------------
     УНИВЕРСАЛЬНЫЙ СТЕППЕР (+/-)
     ------------------------------------------------------------------------ */
  function initStepper(containerId, valueId, min, max, getValue, setValue) {
    const container = document.getElementById(containerId);
    const valueEl = document.getElementById(valueId);
    container.querySelectorAll('.calc-stepper__btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.step);
        const next = Math.min(max, Math.max(min, getValue() + delta));
        setValue(next);
        valueEl.textContent = String(next);
        updateSummary();
      });
    });
    valueEl.textContent = String(getValue());
  }

  /* ------------------------------------------------------------------------
     ПАНЕЛЬ: ОКНА ПВХ
     ------------------------------------------------------------------------ */
  function refreshWindowArea() {
    const s = state.windows;
    const areaM2 = Math.max(0, (s.width / 1000) * (s.height / 1000));
    document.getElementById('winAreaHint').innerHTML =
      `Площадь одного элемента: <strong>≈ ${areaM2.toFixed(2)} м²</strong>${s.qty > 1 ? ` · всего ≈ <strong>${(areaM2 * s.qty).toFixed(2)} м²</strong>` : ''}`;
  }

  function renderWindowTypeCards() {
    renderCardGroup(document.getElementById('windowTypeCards'), WINDOW_TYPES, state.windows.typeId, null, (item) => {
      state.windows.typeId = item.id;
      state.windows.width = item.width;
      state.windows.height = item.height;
      document.getElementById('winWidth').value = item.width;
      document.getElementById('winHeight').value = item.height;
      renderWindowTypeCards();
      refreshWindowArea();
      updateSummary();
    });
  }

  function renderWindowProfileCards() {
    renderCardGroup(
      document.getElementById('windowProfileCards'),
      WINDOW_PROFILES,
      state.windows.profileId,
      (item) => `${money(item.pricePerM2)}<span>/ м²</span>`,
      (item) => {
        state.windows.profileId = item.id;
        renderWindowProfileCards();
        renderWindowOptionGroups(); // цены доп. створок зависят от числа камер
        updateSummary();
      }
    );
  }

  function renderWindowOptionGroups() {
    renderOptionGroups(document.getElementById('windowOptionGroups'), WINDOW_OPTION_GROUPS, state.windows.options, getWindowOptionPrice, (opt) => {
      if (state.windows.options.has(opt.id)) state.windows.options.delete(opt.id);
      else state.windows.options.add(opt.id);
      renderWindowOptionGroups();
      updateSummary();
    });
  }

  function initWindowPanel() {
    renderWindowTypeCards();
    renderWindowProfileCards();
    renderWindowOptionGroups();

    const widthInput = document.getElementById('winWidth');
    const heightInput = document.getElementById('winHeight');
    widthInput.value = state.windows.width;
    heightInput.value = state.windows.height;

    widthInput.addEventListener('input', () => {
      state.windows.width = Math.min(4000, Math.max(400, Number(widthInput.value) || 0));
      refreshWindowArea();
      updateSummary();
    });
    heightInput.addEventListener('input', () => {
      state.windows.height = Math.min(2800, Math.max(400, Number(heightInput.value) || 0));
      refreshWindowArea();
      updateSummary();
    });

    initStepper('winQtyStepper', 'winQtyValue', 1, 20,
      () => state.windows.qty,
      (v) => { state.windows.qty = v; refreshWindowArea(); });

    refreshWindowArea();
  }

  /* ------------------------------------------------------------------------
     ПАНЕЛЬ: БАЛКОНЫ И ЛОДЖИИ
     ------------------------------------------------------------------------ */
  function renderBalconyKindCards() {
    renderCardGroup(document.getElementById('balconyKindCards'), BALCONY_KINDS, state.balcony.kindId, null, (item) => {
      state.balcony.kindId = item.id;
      state.balcony.sides = item.defaultSides;
      document.getElementById('balSideValue').textContent = String(item.defaultSides);
      renderBalconyKindCards();
      updateSummary();
    });
  }

  function renderBalconyTypeCards() {
    renderCardGroup(
      document.getElementById('balconyTypeCards'),
      BALCONY_TYPES,
      state.balcony.typeId,
      (item) => `${money(item.pricePerMeter)}<span>/ пог. м</span>`,
      (item) => {
        state.balcony.typeId = item.id;
        renderBalconyTypeCards();
        updateSummary();
      }
    );
  }

  function renderBalconyOptionGroups() {
    renderOptionGroups(document.getElementById('balconyOptionGroups'), BALCONY_OPTION_GROUPS, state.balcony.options, (opt) => opt.price, (opt) => {
      if (state.balcony.options.has(opt.id)) state.balcony.options.delete(opt.id);
      else state.balcony.options.add(opt.id);
      renderBalconyOptionGroups();
      updateSummary();
    });
  }

  function initBalconyPanel() {
    renderBalconyKindCards();
    renderBalconyTypeCards();
    renderBalconyOptionGroups();

    const lengthInput = document.getElementById('balLength');
    lengthInput.value = state.balcony.length;
    lengthInput.addEventListener('input', () => {
      state.balcony.length = Math.min(12, Math.max(1, Number(lengthInput.value) || 0));
      updateSummary();
    });

    initStepper('balSideStepper', 'balSideValue', 0, 2,
      () => state.balcony.sides,
      (v) => { state.balcony.sides = v; });
  }

  /* ------------------------------------------------------------------------
     ФОРМА ЗАЯВКИ (фейковая отправка — та же схема, что и в lead-форме
     на главной: маска телефона, валидация, имитация задержки сети)
     ------------------------------------------------------------------------ */
  function formatRuPhone(raw) {
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('8')) digits = '7' + digits.slice(1);
    if (!digits.startsWith('7')) digits = '7' + digits;
    digits = digits.slice(0, 11);
    const rest = digits.slice(1);
    let out = '+7';
    if (rest.length > 0) out += ' (' + rest.slice(0, 3);
    if (rest.length >= 3) out += ')';
    if (rest.length > 3) out += ' ' + rest.slice(3, 6);
    if (rest.length > 6) out += '-' + rest.slice(6, 8);
    if (rest.length > 8) out += '-' + rest.slice(8, 10);
    return out;
  }
  function isValidRuPhone(value) {
    return value.replace(/\D/g, '').length === 11;
  }

  function initLeadForm() {
    const form = document.getElementById('calcLeadForm');
    const phoneInput = document.getElementById('calcLeadPhone');
    const nameInput = document.getElementById('calcLeadName');
    const validation = document.getElementById('calcLeadValidation');
    const submitBtn = document.getElementById('calcLeadSubmit');
    const note = document.getElementById('calcLeadNote');
    if (!form) return;

    // Антиспам: тот же принцип, что в script.js (initLeadForm/initQuiz) —
    // honeypot-поле + минимальное время до отправки. Оба файла живут в
    // разных замыканиях, поэтому проверка продублирована здесь, а не
    // импортирована. См. подробное пояснение в script.js рядом с
    // isLikelyBotSubmit — те же оговорки применимы и тут.
    const MIN_FORM_FILL_MS = 1800;
    const formRenderedAt = performance.now();
    function isLikelyBotSubmit() {
      const hp = form.querySelector('.hp-field input');
      if (hp && hp.value.trim() !== '') return true;
      if ((performance.now() - formRenderedAt) < MIN_FORM_FILL_MS) return true;
      return false;
    }

    phoneInput.addEventListener('input', () => {
      const pos = phoneInput.selectionStart;
      phoneInput.value = formatRuPhone(phoneInput.value);
      phoneInput.classList.remove('is-invalid');
      validation.classList.remove('is-visible');
      if (typeof phoneInput.setSelectionRange === 'function') {
        phoneInput.setSelectionRange(phoneInput.value.length, phoneInput.value.length);
      }
      void pos;
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (submitBtn.classList.contains('is-loading') || submitBtn.classList.contains('is-success')) return;

      if (isLikelyBotSubmit()) return;

      if (!isValidRuPhone(phoneInput.value)) {
        phoneInput.classList.add('is-invalid');
        validation.classList.add('is-visible');
        return;
      }

      submitBtn.classList.add('is-loading');

      /* ---------- ИМИТАЦИЯ ОТПРАВКИ (заменить на реальный fetch к бэкенду) ---------- */
      setTimeout(() => {
        submitBtn.classList.remove('is-loading');
        submitBtn.classList.add('is-success');
        form.classList.add('is-submitted');
        phoneInput.disabled = true;
        if (nameInput) nameInput.disabled = true;
        note.classList.add('is-visible');
      }, 1400);
    });
  }

  /* ------------------------------------------------------------------------
     МОБИЛЬНАЯ ШТОРКА С ИТОГОМ
     ------------------------------------------------------------------------ */
  function initMobileSheet() {
    const openBtn = document.getElementById('calcMobileOpen');
    const backdrop = document.getElementById('calcSheetBackdrop');
    if (!openBtn || !backdrop) return;

    function open() { document.body.classList.add('calc-sheet-open'); }
    function close() { document.body.classList.remove('calc-sheet-open'); }

    openBtn.addEventListener('click', open);
    backdrop.addEventListener('click', close);
  }

  /* ------------------------------------------------------------------------
     ПОЯВЛЕНИЕ ШАГОВ ПРИ СКРОЛЛЕ ([data-reveal] уже описан в style.css)
     ------------------------------------------------------------------------ */
  function initScrollReveal() {
    const items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!('IntersectionObserver' in window) || reduceMotion) {
      items.forEach((it) => it.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    items.forEach((it) => observer.observe(it));
  }

  /* ------------------------------------------------------------------------
     ИНИЦИАЛИЗАЦИЯ
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initWindowPanel();
    initBalconyPanel();
    initTabs();
    initLeadForm();
    initMobileSheet();
    initScrollReveal();
    updateSummary();
  });
})();
