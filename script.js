/* ==========================================================================
   script.js — Этап 1
   Модули: BeforeAfterSlider, SmoothScrollCTA, SalesTooltips
   Чистый Vanilla JS, без зависимостей.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     МОДУЛЬ 0: Режим экономии ресурсов
     Определяем слабое устройство/медленную сеть один раз при загрузке и
     вешаем класс на <html>. Дальше все модули просто читают этот флаг —
     дорогие в перерисовке вещи (пружинная физика на каждый кадр, бесконечный
     rAF-намёк, backdrop-filter, декоративные маски) в этом режиме упрощаются
     или отключаются, а базовый layout и цвета не меняются.
     ------------------------------------------------------------------------ */
  /* ==========================================================================
     !!! НЕ ТРОГАТЬ БЕЗ РАЗРЕШЕНИЯ ПОЛЬЗОВАТЕЛЯ !!!
     Ниже — детектор "слабого" режима (REDUCE_FX) и весь МОДУЛЬ 1 (слайдер
     "До/После", строки ~110-345 по факту после этого блока). От REDUCE_FX
     зависит и слайдер "До/После", и ползунок площади в квиз-калькуляторе
     (см. МОДУЛЬ "Квиз-калькулятор" ниже, в частности settleAreaToInteger /
     startAreaMomentum / spring-физика). Пользователь уже дважды жаловался
     на регресс в этой зоне — любое следующее изменение здесь и в области
     обоих ползунков ("до/после" и "площадь") ТРЕБУЕТ явного запроса и
     подтверждения, а не "заодно почистил"/"заодно улучшил". Если что-то
     тут кажется неидеальным — сначала спросить, потом трогать.
     ========================================================================== */
  var REDUCE_FX = false;
  (function detectPerfMode() {
    try {
      var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      var saveData = !!(conn && conn.saveData);
      // ВАЖНО: effectiveType здесь намеренно НЕ используется. Это не живое
      // измерение скорости, а скользящая эвристика браузера по истории
      // последних передач — сразу после обновления страницы (пока сама
      // страница ещё грузит свои картинки/шрифты) она нередко на секунду
      // показывает "3g" даже на нормальном вайфае, а на следующей загрузке —
      // с уже другой историей — "4g". Именно это качание туда-сюда между
      // обновлениями страницы и включало/выключало REDUCE_FX через раз —
      // отсюда "то намёк слайдера не проигрывается, то всё нормально"
      // без видимой причины при обычном F5. saveData и параметры железа
      // ниже — сигналы, которые не скачут между перезагрузками одной и той
      // же страницы на одном и том же устройстве, поэтому остаются.
      var lowMem = 'deviceMemory' in navigator && navigator.deviceMemory <= 4;
      var lowCpu = 'hardwareConcurrency' in navigator && navigator.hardwareConcurrency <= 4;
      REDUCE_FX = saveData || (lowMem && lowCpu);
    } catch (err) {
      REDUCE_FX = false; // API недоступно (Safari и т.п.) — просто остаёмся на полном режиме
    }
    if (REDUCE_FX) document.documentElement.classList.add('reduce-fx');

    // Реагируем и на смену сети на лету (пользователь встал в лифт, включил
    // экономию трафика) — на лету снимаем тяжёлые эффекты, но не навешиваем
    // заново, чтобы не дёргать интерфейс туда-сюда. Здесь тоже только
    // saveData — по той же причине, что и выше.
    var conn2 = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn2 && conn2.addEventListener) {
      conn2.addEventListener('change', function () {
        var nowSlow = !!conn2.saveData;
        if (nowSlow && !REDUCE_FX) {
          REDUCE_FX = true;
          document.documentElement.classList.add('reduce-fx');
        }
      });
    }
  })();

  /* ------------------------------------------------------------------------
     МОДУЛЬ 1: Слайдер "До / После"
     !!! НЕ ТРОГАТЬ БЕЗ РАЗРЕШЕНИЯ — см. пометку у REDUCE_FX выше !!!
     ------------------------------------------------------------------------ */
  function initBeforeAfterSlider() {
    const frame = document.getElementById('baFrame');
    const clip  = document.getElementById('baClip');
    const line  = document.getElementById('baLine');
    const range = document.getElementById('baRange');
    const handle = frame ? frame.querySelector('.ba-slider__handle') : null;
    const tagBefore = frame ? frame.querySelector('.ba-slider__tag--before') : null;
    const tagAfter  = frame ? frame.querySelector('.ba-slider__tag--after') : null;

    if (!frame || !clip || !line || !range) return;

    let isDragging = false;
    let frameRect = null;       // кэш размеров блока — не пересчитываем на каждое движение
    let displayValue = 50;      // текущее отрисовываемое положение (сглаженное)
    let targetValue = 50;       // "сырое" положение курсора/пальца, к которому догоняем
    let springRafId = null;     // id текущего кадра пружинной анимации
    let lastFrameTs = null;     // таймстамп предыдущего кадра — для расчёта dt (независимо от FPS)

    // Скорость "нагона" цели: чем меньше — тем больше ощущается вес/инерция при драге,
    // чем больше — тем более "приклеенным" к курсору кажется слайдер.
    // TIME_CONSTANT в мс — за это время сокращается ~63% отставания (экспонента).
    // Считаем от реального dt, а не от количества кадров — на слабых устройствах
    // с низким FPS слайдер всё равно доедет плавно, а не "запаздает навсегда".
    const DRAG_TIME_CONSTANT = 130;

    // Насколько близко к краю (в %) надпись начинает растворяться
    const TAG_FADE_ZONE = 14;

    function updateTags(value) {
      if (!tagBefore || !tagAfter) return;
      // «До» относится к левой (обрезаемой) части — гаснет, когда область почти пропадает у левого края
      tagBefore.style.opacity = String(Math.min(1, value / TAG_FADE_ZONE));
      // «После» относится к правой части — гаснет, когда обрезка почти закрывает всё до правого края
      tagAfter.style.opacity = String(Math.min(1, (100 - value) / TAG_FADE_ZONE));
    }

    function cacheFrameRect() {
      frameRect = frame.getBoundingClientRect();
    }

    // clip-path и transform вместо width/left — оба чисто композитные свойства,
    // браузер не пересчитывает раскладку страницы на каждый кадр (см. комментарий
    // в CSS у .ba-slider__clip). Отсюда и плавность на слабых кадр-рейтах, и то,
    // что драг слайдера больше не "тормозит" остальной скролл страницы.
    function applyPosition(percent) {
      const value = Math.min(100, Math.max(0, percent));
      clip.style.clipPath = `inset(0 ${100 - value}% 0 0)`;
      const widthPx = frameRect ? frameRect.width : frame.offsetWidth;
      line.style.transform = `translateX(${(widthPx * value) / 100}px)`;
      range.value = value;
      updateTags(value);
    }

    // Публичная точка входа для программных сдвигов (намёк, resize, клавиатура) —
    // мгновенный снап без пружины: там "вес" не нужен, важна предсказуемость
    function setPosition(percent) {
      cacheFrameRect();
      displayValue = percent;
      targetValue = percent;
      if (springRafId !== null) {
        cancelAnimationFrame(springRafId);
        springRafId = null;
      }
      frame.classList.remove('is-dragging');
      applyPosition(percent);
    }

    function percentFromClientX(clientX) {
      if (!frameRect) cacheFrameRect();
      const x = clientX - frameRect.left;
      return (x / frameRect.width) * 100;
    }

    // Пружинная догонялка: каждый кадр сокращаем разницу между тем, что видно,
    // и тем, куда реально указывает курсор/палец — экспоненциальное сближение,
    // независимое от FPS (через dt), поэтому и на слабых устройствах не "лагает",
    // а просто едет чуть более степенно вместо мгновенной телепортации 1:1.
    function springStep(ts) {
      if (lastFrameTs === null) lastFrameTs = ts;
      const dt = Math.min(ts - lastFrameTs, 48); // клампим скачок dt при фризах вкладки
      lastFrameTs = ts;

      const diff = targetValue - displayValue;
      const settled = Math.abs(diff) < 0.05 && !isDragging;

      if (settled) {
        displayValue = targetValue;
        applyPosition(displayValue);
        springRafId = null;
        lastFrameTs = null;
        frame.classList.remove('is-dragging');
        return;
      }

      const factor = 1 - Math.exp(-dt / DRAG_TIME_CONSTANT);
      displayValue += diff * factor;
      applyPosition(displayValue);
      springRafId = requestAnimationFrame(springStep);
    }

    function scheduleDragUpdate(percent) {
      targetValue = Math.min(100, Math.max(0, percent));
      frame.classList.add('is-dragging'); // отключает CSS-transition — позицией теперь рулит JS

      // На слабых устройствах/медленных сетях пружинную интерполяцию не считаем —
      // это самый горячий путь (пересчёт каждый кадр во время драга). Ставим
      // значение сразу: чуть менее "весомо" на вид, зато не подгружает CPU.
      if (REDUCE_FX) {
        displayValue = targetValue;
        applyPosition(displayValue);
        return;
      }

      if (springRafId === null) {
        lastFrameTs = null;
        springRafId = requestAnimationFrame(springStep);
      }
    }

    // --- Управление через нативный range: теперь только клавиатура/скринридеры ---
    // (визуально range лежит поверх frame с pointer-events:none в CSS — раньше он
    // перехватывал все клики/тапы/наведение на себя, из-за чего весь rAF-код ниже
    // реально никогда не срабатывал, а дефолтный CSS-transition на .ba-slider__clip
    // не отключался при живом драге — отсюда и лаг/вязкость при перетаскивании)
    range.addEventListener('input', () => {
      stopHint();
      setPosition(Number(range.value));
    });

    // --- Управление перетаскиванием прямо по изображению (десктоп + тач) ---
    frame.addEventListener('pointerdown', (e) => {
      stopHint();
      isDragging = true;
      frame.setPointerCapture(e.pointerId);
      cacheFrameRect();
      scheduleDragUpdate(percentFromClientX(e.clientX));
    });

    frame.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      scheduleDragUpdate(percentFromClientX(e.clientX));
    });

    ['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => {
      frame.addEventListener(evt, () => {
        isDragging = false;
        // is-dragging и rAF-цикл НЕ обрываем резко — даём пружине доиграть
        // короткий "довесок" до точки отпускания, это и даёт ощущение веса
      });
    });

    // Инициализация + пересчёт размеров при изменении окна (через rAF-троттлинг —
    // на слабых устройствах resize может сыпать десятками событий подряд)
    setPosition(Number(range.value));
    let resizeRafId = null;
    window.addEventListener('resize', () => {
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null;
        setPosition(Number(range.value));
      });
    });

    /* ----------------------------------------------------------------------
       Намёк на интерактивность: при загрузке страницы слегка "покачиваем"
       ползунок туда-сюда и подсвечиваем рукоятку пульсацией, чтобы было
       понятно, что её можно тянуть. Проигрывается один раз как непрерывная
       синусоида через requestAnimationFrame (без дискретных прыжков —
       это даёт настоящую плавность, а не "три рывка с паузами") и сразу
       прерывается, как только пользователь начинает взаимодействовать сам.
       ---------------------------------------------------------------------- */
    let hintFinished = false;
    let hintRafId = null;

    function stopHint() {
      if (hintFinished) return;
      hintFinished = true;
      if (hintRafId !== null) {
        cancelAnimationFrame(hintRafId);
        hintRafId = null;
      }
      if (handle) handle.classList.remove('is-hint');
      frame.classList.remove('is-hint-playing');
      frame.style.removeProperty('--glow-intensity');
      window.removeEventListener('scroll', handleHintScroll);
    }

    function playHint() {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) return;

      const DURATION = 2800;   // мс — один полный цикл влево-вправо-обратно
      const AMPLITUDE = 24;    // % отклонения от центра в каждую сторону
      const START_DELAY = 500; // небольшая пауза перед стартом, чтобы страница успела "осесть"

      cacheFrameRect();
      if (handle) handle.classList.add('is-hint');
      frame.classList.add('is-hint-playing');

      let startTs = null;

      // easeInOutSine: нулевая производная на обоих концах — без неё (голая
      // синусоида от линейного времени) скорость была бы максимальной прямо
      // в момент старта из состояния покоя, отсюда и ощущение "рывка"
      function eased(t) { return (1 - Math.cos(t * Math.PI)) / 2; }

      function step(ts) {
        if (hintFinished) return;
        if (startTs === null) startTs = ts + START_DELAY;
        const elapsed = ts - startTs;

        if (elapsed < 0) {
          hintRafId = requestAnimationFrame(step);
          return;
        }

        const t = Math.min(elapsed / DURATION, 1);
        // Раньше здесь была "голая" синусоида от линейного времени — у неё скорость
        // МАКСИМАЛЬНА прямо в момент старта из состояния покоя (мгновенный рывок),
        // и такая же резкая в конце. Отсюда и ощущение "дёрганости".
        // Пропускаем время через ease-in-out (сама по себе синусоида-обёртка с
        // нулевой производной на концах) и уже ЕЁ подаём в аргумент полного цикла —
        // тогда скорость нулевая в начале, в обеих крайних точках (естественная
        // пауза на развороте, как будто слайдер имеет вес) и в конце — то есть
        // настоящий плавный разгон/торможение ("инерция"), а не роботизированный рывок.
        const angle = eased(t) * Math.PI * 2;
        const value = 50 - AMPLITUDE * Math.sin(angle);
        applyPosition(value);

        // Блик света, бегущий по линии разреза: тематически это буквально свет,
        // скользящий по потолку. Яркость привязана к МОДУЛЮ скорости движения
        // (максимальна, когда линия пролетает через центр, гаснет на разворотах) —
        // считается из уже вычисленного угла, без доп. тригонометрии по кадрам,
        // поэтому цена кадра не растёт и на слабых устройствах не лагает.
        const glow = 0.35 + 0.65 * Math.abs(Math.cos(angle));
        frame.style.setProperty('--glow-intensity', glow.toFixed(2));

        if (t < 1) {
          hintRafId = requestAnimationFrame(step);
        } else {
          stopHint();
        }
      }

      hintRafId = requestAnimationFrame(step);
    }

    // Останавливаем намёк при первом же реальном взаимодействии — в том числе
    // при скролле. Раньше намёк слушал только pointerdown/touchstart по самому
    // слайдеру: если человек вместо клика по слайдеру сразу начинал скроллить
    // страницу, намёк продолжал крутить rAF ещё secund 2-3 (пересчёт clip-path,
    // transform, CSS-переменной свечения на каждый кадр) — и именно это отжирало
    // главный поток ровно в момент первого скролля, отсюда ощущение "рваности"
    // и пропавшей инерции сразу после загрузки страницы.
    ['pointerdown', 'touchstart'].forEach((evt) => {
      frame.addEventListener(evt, stopHint, { once: true, passive: true });
    });
    range.addEventListener('pointerdown', stopHint, { once: true });

    // 'scroll' раньше слушался с { once:true } без всякого порога — а браузер
    // сам присылает 1-2 фантомных scroll-события ещё ДО того, как пользователь
    // хоть пальцем шевельнул: восстановление позиции скролла при заходе назад/
    // вперёд (bfcache, «Вернуться на сайт» из privacy.html), доля пикселя
    // сдвига от догрузки шрифта/картинки над слайдером и т.п. Именно из-за
    // этого намёк иногда обрывался мгновенно, ещё не начавшись, и при
    // повторном заходе на страницу мог вообще не проиграться — выглядело как
    // "сломалась анимация". Теперь считаем скроллом только реальный сдвиг
    // больше небольшого порога от точки, зафиксированной на старте намёка —
    // фантомные микро-сдвиги игнорируются, а осознанный скролл пользователя
    // по-прежнему прерывает намёк сразу.
    const SCROLL_STOP_THRESHOLD = 24; // px
    let hintScrollBaseline = null;
    function handleHintScroll() {
      if (hintScrollBaseline === null) {
        hintScrollBaseline = window.scrollY;
        return;
      }
      if (Math.abs(window.scrollY - hintScrollBaseline) > SCROLL_STOP_THRESHOLD) {
        window.removeEventListener('scroll', handleHintScroll);
        stopHint();
      }
    }
    window.addEventListener('scroll', handleHintScroll, { passive: true });
    window.addEventListener('wheel', stopHint, { once: true, passive: true });

    // На слабых устройствах и медленных сетях пропускаем декоративный намёк —
    // это чистая полировка ценой ~3с непрерывного requestAnimationFrame,
    // сам слайдер при этом остаётся полностью рабочим
    if (!REDUCE_FX) playHint();
  }
  /* !!! КОНЕЦ ЗОНЫ "СЛАЙДЕР ДО/ПОСЛЕ, НЕ ТРОГАТЬ БЕЗ РАЗРЕШЕНИЯ" !!! */

  /* ------------------------------------------------------------------------
     МОДУЛЬ 2: Плавный скролл для CTA-кнопок
     Работает с любой кнопкой/ссылкой с атрибутом [data-scroll-target]
     ------------------------------------------------------------------------ */
  function initSmoothScrollCTA() {
    const triggers = document.querySelectorAll('[data-scroll-target]');

    triggers.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetSelector = btn.getAttribute('data-scroll-target');
        const target = document.querySelector(targetSelector);

        // короткий "пульс" для мгновенной визуальной обратной связи
        btn.classList.remove('btn--pulse');
        void btn.offsetWidth; // форсируем reflow, чтобы анимация перезапустилась
        btn.classList.add('btn--pulse');

        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 3: Sales Tooltips ("Режим презентации" для владельца бизнеса)
     Открытие по клику/тапу (плюс hover через CSS на десктопе),
     закрытие по клику вне блока или повторному клику.
     ------------------------------------------------------------------------ */
  function initSalesTooltips() {
    const badges = document.querySelectorAll('.sales-badge[data-tooltip]');

    badges.forEach((badge) => {
      const tooltip = document.getElementById(badge.getAttribute('data-tooltip'));
      if (!tooltip) return;

      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = tooltip.classList.contains('is-open');

        // закрываем все остальные открытые подсказки
        document.querySelectorAll('.sales-tooltip.is-open').forEach((t) => {
          t.classList.remove('is-open');
        });
        document.querySelectorAll('.sales-badge[aria-expanded="true"]').forEach((b) => {
          b.setAttribute('aria-expanded', 'false');
        });

        if (!isOpen) {
          tooltip.classList.add('is-open');
          badge.setAttribute('aria-expanded', 'true');
        }
      });
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.sales-tooltip.is-open').forEach((t) => {
        t.classList.remove('is-open');
      });
      document.querySelectorAll('.sales-badge[aria-expanded="true"]').forEach((b) => {
        b.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ------------------------------------------------------------------------
     ОБЩИЙ ХЕЛПЕР: маска российского номера телефона
     Вынесен на уровень модуля, а не спрятан внутри одной формы — теперь его
     переиспользуют и квиз (шаг 4), и отдельная форма заявки "Как мы работаем"
     ниже, без дублирования одной и той же логики форматирования дважды.
     Российский номер: 11 цифр, из них первая всегда логически "7".
     Если человек начинает писать с 9 — это код 900-й серии без ведущей
     цифры, подставляем 7 сами. Если начинает с 8 (привычный "восьмёрка"
     вместо +7) — заменяем её на 7, дальше человек как ни в чём не бывало
     продолжает набирать с девятки. Дальше форматируем как +7 (XXX) XXX-XX-XX.
     ------------------------------------------------------------------------ */
  function normalizeLeadingPhoneDigit(digits) {
    if (!digits) return digits;
    if (digits[0] === '8') return '7' + digits.slice(1);
    if (digits[0] === '9') return '7' + digits;
    return digits;
  }

  function formatRuPhone(rawValue) {
    let digits = rawValue.replace(/\D/g, '');
    digits = normalizeLeadingPhoneDigit(digits);
    if (digits && digits[0] !== '7') digits = '7' + digits; // на случай вставки без кода
    digits = digits.slice(0, 11);

    if (!digits) return '';

    const rest = digits.slice(1); // цифры после ведущей "7"
    let out = '+7';
    if (rest.length > 0) out += ' (' + rest.slice(0, 3);
    if (rest.length >= 3) out += ')';
    if (rest.length > 3) out += ' ' + rest.slice(3, 6);
    if (rest.length > 6) out += '-' + rest.slice(6, 8);
    if (rest.length > 8) out += '-' + rest.slice(8, 10);
    return out;
  }

  function isValidRuPhone(value) {
    // Значение поля всегда уже пропущено через formatRuPhone, так что тут
    // просто проверяем, что набраны все 10 цифр после ведущей "7".
    const digits = value.replace(/\D/g, '');
    return digits.length === 11;
  }

  // Навешивает живую маску на любой <input>: форматирует по мере ввода,
  // ставит курсор в конец, снимает состояние ошибки при следующем вводе.
  // onInput(formattedValue) вызывается после каждого форматирования — формы
  // используют его, чтобы, например, пересчитать высоту контейнера.
  function attachPhoneMask(input, onInput) {
    if (!input) return;
    input.addEventListener('input', () => {
      const formatted = formatRuPhone(input.value);
      input.value = formatted;
      const pos = formatted.length;
      if (typeof input.setSelectionRange === 'function') {
        input.setSelectionRange(pos, pos);
      }
      input.classList.remove('is-invalid');
      if (typeof onInput === 'function') onInput(formatted);
    });
  }

  /* ------------------------------------------------------------------------
     ОБЩИЙ ХЕЛПЕР: базовая антиспам-проверка форм (honeypot + time-trap)
     Это ЛЁГКАЯ клиентская защита — она отсекает массовых ботов, которые
     программно находят поля формы и заполняют/сабмитят их напрямую (в
     обход буфера обмена и реального клика по кнопке), но НЕ защищает от
     целевого бота, написанного конкретно под этот сайт: он читает тот же
     script.js и может обойти обе проверки. Для серьёзной защиты, когда
     появится реальный бэкенд, добавьте туда же серверную проверку honeypot-
     поля (см. name="hp_confirm" в HTML) — и, если пойдёт массовый спам,
     Cloudflare Turnstile или hCaptcha на самой форме.

     Проверяет два признака:
     1) honeypot-поле (.hp-field input) заполнено — реальный человек его
        не видит и не может заполнить, следовательно это скрипт;
     2) форма отправлена быстрее MIN_FILL_MS с момента, как её увидели —
        человеку физически не хватит времени ввести телефон за такое время.
     Возвращает true, если отправку нужно тихо заблокировать (без ошибки
     на экране — чтобы не подсказывать боту, что именно его отличило от
     человека).
     ------------------------------------------------------------------------ */
  const MIN_FORM_FILL_MS = 1800;

  function isLikelyBotSubmit(form, renderedAt) {
    const hp = form.querySelector('.hp-field input');
    if (hp && hp.value.trim() !== '') return true;
    if (renderedAt && (performance.now() - renderedAt) < MIN_FORM_FILL_MS) return true;
    return false;
  }


  function initQuizCalculator() {
    const TOTAL_STEPS = 4;

    const steps      = document.querySelectorAll('.quiz__step');
    const quizStepsTrack = document.getElementById('quizSteps');
    const quizCardEl   = document.querySelector('.quiz__card');
    const nav         = document.getElementById('quizNav');
    const backBtn      = document.getElementById('quizBack');
    const nextBtn       = document.getElementById('quizNext');
    const progressSteps  = document.querySelectorAll('.quiz__progress-step');
    const progressLabel   = document.getElementById('quizProgressLabel');

    const areaRange   = document.getElementById('quizAreaRange');
    const areaValue    = document.getElementById('quizAreaValue');
    const areaRangeWrap = document.querySelector('.quiz__range-wrap');
    const areaTooltip  = document.getElementById('quizAreaTooltip');

    const textureValidation = document.getElementById('quizTextureValidation');
    const lightingValidation = document.getElementById('quizLightingValidation');

    const resultValue = document.getElementById('quizResultValue');
    const recapEl = document.getElementById('quizRecap');

    const form        = document.getElementById('quizForm');
    const phoneInput   = document.getElementById('quizPhone');
    const phoneValidation = document.getElementById('quizPhoneValidation');
    const submitBtn     = document.getElementById('quizSubmit');
    const successNote    = document.getElementById('quizSuccessNote');

    if (!steps.length || !quizStepsTrack || !nav || !backBtn || !nextBtn || !areaRange || !form) return;

    // Момент, когда форма стала доступна — точка отсчёта для time-trap проверки антиспама
    const quizFormRenderedAt = performance.now();

    let currentStep = 1;
    const state = { texture: null, lighting: null };

    // Ориентировочные цены за м² по типу профиля + доплата за стеклопакет — демо-цифры
    const TEXTURE_PRICE = { mat: 8000, glossy: 10500, satin: 13500 };
    const LIGHTING_ADDON = { chandelier: 0, spots: 1000, lines: 1800 };
    const TEXTURE_LABEL = { mat: 'Эконом (3-камерный)', glossy: 'Стандарт (5-камерный)', satin: 'Премиум (REHAU/KBE)' };
    const LIGHTING_LABEL = { chandelier: 'Однокамерный', spots: 'Двухкамерный', lines: 'Энергосберегающий' };

    function shake(el) {
      el.classList.remove('is-shake');
      void el.offsetWidth; // форсируем reflow, чтобы анимация могла запуститься повторно
      el.classList.add('is-shake');
    }

    /* ---------- Шаг 1: площадь ----------
       !!! ДАЛЬШЕ ДО КОНЦА РУЧНОГО ВВОДА ПЛОЩАДИ (см. закрывающую пометку
       ниже) — ПОЛЗУНОК ПЛОЩАДИ, НЕ ТРОГАТЬ БЕЗ РАЗРЕШЕНИЯ !!! */
    function updateAreaFill() {
      const min = Number(areaRange.min);
      const max = Number(areaRange.max);
      const percent = ((Number(areaRange.value) - min) / (max - min)) * 100;
      areaRange.style.background =
        `linear-gradient(to right, var(--color-cta) ${percent}%, var(--color-bg-soft) ${percent}%)`;
      if (areaTooltip) {
        areaTooltip.style.left = percent + '%';
        areaTooltip.textContent = Math.round(Number(areaRange.value)) + ' м²';
      }
    }

    areaRange.addEventListener('input', () => {
      stopAreaGlide(); // человек взялся за сам ползунок руками — плавный доезд от текста больше не актуален
      stopAreaMomentum();
      areaValue.value = Math.round(Number(areaRange.value));
      updateAreaFill();
      if (isDraggingArea) recordDragSample();
    });
    updateAreaFill();

    // Подсказка-пузырь показывается только пока реально тянут/фокусируют ползунок,
    // а заодно здесь же собираем сэмплы для инерции при перетаскивании (см. ниже)
    let isDraggingArea = false;
    let dragSamples = [];

    if (areaRangeWrap) {
      ['pointerdown', 'touchstart'].forEach((evt) => {
        areaRange.addEventListener(evt, () => {
          areaRangeWrap.classList.add('is-active');
          isDraggingArea = true;
          stopAreaMomentum();
          dragSamples = [{ value: Number(areaRange.value), ts: performance.now() }];
        });
      });
      ['pointerup', 'touchend', 'pointercancel'].forEach((evt) => {
        areaRange.addEventListener(evt, () => {
          areaRangeWrap.classList.remove('is-active');
          endAreaDrag();
        });
      });
      areaRange.addEventListener('focus', () => areaRangeWrap.classList.add('is-active'));
      areaRange.addEventListener('blur', () => areaRangeWrap.classList.remove('is-active'));
      areaRangeWrap.addEventListener('animationend', (e) => {
        if (e.animationName === 'rangeThumbSettle') areaRangeWrap.classList.remove('quiz__range-wrap--settle');
      });
    }

    // --- Небольшой "пульс" на цифре в момент, когда доезд/инерция окончательно
    // остановились — тактильный акцент, что значение "село" на место ---
    function pulseAreaValue() {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      areaValue.classList.remove('quiz__area-value--pulse');
      void areaValue.offsetWidth; // форсируем reflow, чтобы анимация запускалась повторно
      areaValue.classList.add('quiz__area-value--pulse');
    }

    // --- Инерция при перетаскивании: если ползунок отпустили на скорости
    // ("флик"), он не останавливается мгновенно, а продолжает движение с
    // затуханием, как физический объект, и плавно тормозит у границ ---
    const DRAG_SAMPLE_WINDOW = 120; // мс — скорость считаем по сэмплам за это окно
    const MOMENTUM_FRICTION = 0.0032; // скорость затухает экспоненциально с этим коэффициентом
    const MOMENTUM_MIN_VELOCITY = 0.014; // м²/мс — ниже порога отпускание не считаем фликом
    // Раньше обычный клик по треку (без реального перетаскивания) тоже попадал
    // под инерцию: pointerdown фиксировал сэмпл со СТАРЫМ значением, нативный
    // клик почти в тот же кадр менял value и рождал 'input' со НОВЫМ значением
    // — итого ровно 2 сэмпла с dt в пару миллисекунд. При таком крошечном dt
    // (value2 - value1) / dt превращался в аномально огромную "скорость", и
    // startAreaMomentum отправлял значение в 0 или 100 почти мгновенно —
    // это и был баг "тыкаю в конкретное место, а он улетает на 0/100".
    // Плюс отдельная причина того же класса: если аккуратно довести ползунок
    // до нужного места и подержать его так долю секунды перед отпусканием,
    // сэмплы за последние 120мс всё равно могли содержать движение ИЗ момента
    // до остановки — оценка скорости получалась не по факту "я только что
    // отпустил на ходу", а по устаревшему движению, и ползунок "долетал"
    // дальше того места, где его реально остановили.
    // Теперь для настоящего флика требуется не только достаточная скорость,
    // но и (а) хотя бы несколько сэмплов в окне (одиночный клик даёт максимум
    // два — до и после самого клика), и (б) чтобы последнее реальное движение
    // было прямо перед отпусканием, а не какое-то время назад, пока палец уже
    // стоял на месте.
    const MOMENTUM_MIN_SAMPLES = 3;   // сэмплов подряд — меньше бывает только у одиночного клика без протяжки
    const MOMENTUM_MIN_SPAN = 24;     // мс — минимальный охват времени внутри окна сэмплов, иначе dt слишком мал и шумит
    const MOMENTUM_MAX_STILL_GAP = 70; // мс — если с последнего реального движения прошло больше этого, палец уже стоял на месте до отпускания

    let areaMomentumRafId = null;

    function stopAreaMomentum() {
      if (areaMomentumRafId !== null) {
        cancelAnimationFrame(areaMomentumRafId);
        areaMomentumRafId = null;
      }
    }

    function recordDragSample() {
      const now = performance.now();
      dragSamples.push({ value: Number(areaRange.value), ts: now });
      while (dragSamples.length > 1 && now - dragSamples[0].ts > DRAG_SAMPLE_WINDOW) {
        dragSamples.shift();
      }
    }

    // --- Плавный доезд до ближайшего целого числа в самом хвосте инерции ---
    // Используется только когда флик уже почти остановился (скорость ниже
    // MOMENTUM_MIN_VELOCITY), но дробный остаток ещё не равен целому шагу.
    // Та же экспоненциальная математика, что в areaGlideStep, но короче по
    // времени — это не "доезд через всю шкалу", а последний маленький щелчок.
    const AREA_SETTLE_TIME_CONSTANT = 130;

    function settleAreaToInteger(fromValue) {
      const target = Math.round(fromValue);
      let display = fromValue;
      let lastTs = null;

      function step(ts) {
        if (lastTs === null) lastTs = ts;
        const dt = Math.min(ts - lastTs, 48);
        lastTs = ts;

        const diff = target - display;
        if (Math.abs(diff) < 0.02) {
          areaRange.value = target;
          areaValue.value = target;
          updateAreaFill();
          areaMomentumRafId = null;
          pulseAreaValue();
          return;
        }

        const factor = 1 - Math.exp(-dt / AREA_SETTLE_TIME_CONSTANT);
        display += diff * factor;
        areaRange.value = display;
        areaValue.value = Math.round(display);
        updateAreaFill();
        areaMomentumRafId = requestAnimationFrame(step);
      }

      areaMomentumRafId = requestAnimationFrame(step);
    }

    function startAreaMomentum(initialVelocity) {
      let value = Number(areaRange.value);
      let velocity = initialVelocity; // м²/мс
      let lastTs = null;
      const min = Number(areaRange.min);
      const max = Number(areaRange.max);

      function step(ts) {
        if (lastTs === null) lastTs = ts;
        const dt = Math.min(ts - lastTs, 48);
        lastTs = ts;

        velocity *= Math.exp(-MOMENTUM_FRICTION * dt);
        value += velocity * dt;

        if (value <= min) { value = min; velocity = 0; }
        if (value >= max) { value = max; velocity = 0; }

        areaRange.value = value;
        areaValue.value = Math.round(value);
        updateAreaFill();

        if (Math.abs(velocity) > MOMENTUM_MIN_VELOCITY) {
          areaMomentumRafId = requestAnimationFrame(step);
        } else {
          // Раньше здесь стояло мгновенное Math.round(value) — при низкой
          // остаточной скорости дробное значение могло отличаться от целого
          // почти на единицу, и рукоятка резко "телепортировалась" на шаг.
          // Вместо мгновенного скачка доезжаем до ближайшего целого той же
          // плавной пружинной анимацией, что и glideAreaTo — визуально это
          // читается как замедление до полной остановки, а не рывок.
          areaMomentumRafId = null;
          settleAreaToInteger(value);
        }
      }

      areaMomentumRafId = requestAnimationFrame(step);
    }

    function endAreaDrag() {
      if (!isDraggingArea) return;
      isDraggingArea = false;

      const canAnimate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (canAnimate && dragSamples.length >= MOMENTUM_MIN_SAMPLES) {
        const first = dragSamples[0];
        const last = dragSamples[dragSamples.length - 1];
        const dt = last.ts - first.ts;
        const stillGap = performance.now() - last.ts;
        if (dt >= MOMENTUM_MIN_SPAN && stillGap <= MOMENTUM_MAX_STILL_GAP) {
          const velocity = (last.value - first.value) / dt;
          if (Math.abs(velocity) >= MOMENTUM_MIN_VELOCITY) {
            startAreaMomentum(velocity);
            dragSamples = [];
            return;
          }
        }
      }
      dragSamples = [];
      // При step="1" браузер сам квантовал перетаскивание до целых — отсюда и
      // была резкая, ступенчатая рукоятка прямо во время обычного ручного
      // скролла (см. разметку: теперь step="any", тянуть можно плавно по
      // любому дробному положению). Но раз браузер больше не округляет сам,
      // это нужно явно сделать здесь при отпускании — иначе значение так и
      // останется дробным. Доезжаем до ближайшего целого той же плавной
      // анимацией, что и в хвосте инерции, вместо мгновенного скачка.
      if (canAnimate) {
        settleAreaToInteger(Number(areaRange.value));
      } else {
        areaRange.value = Math.round(Number(areaRange.value));
        areaValue.value = areaRange.value;
        updateAreaFill();
      }
      if (canAnimate && areaRangeWrap) {
        areaRangeWrap.classList.remove('quiz__range-wrap--settle');
        void areaRangeWrap.offsetWidth; // форсируем reflow для повторного запуска анимации
        areaRangeWrap.classList.add('quiz__range-wrap--settle');
      }
    }

    // --- Плавный доезд ползунка к цифре, вписанной вручную ---
    // Раньше при ручном вводе числа ползунок мгновенно телепортировался на
    // нужную позицию вместе с каждым нажатием клавиши — работало, но выглядело
    // резко. Теперь ползунок "едет" к введённому значению той же пружинной
    // математикой, что и слайдер "до/после" (экспоненциальное сближение по dt,
    // не зависящее от FPS) — от каждого нажатия клавиши получается небольшой,
    // но живой доезд, а не мгновенный скачок.
    const AREA_GLIDE_TIME_CONSTANT = 200;
    let areaGlideDisplay = Number(areaRange.value);
    let areaGlideTarget = Number(areaRange.value);
    let areaGlideRafId = null;
    let areaGlideLastTs = null;

    function stopAreaGlide() {
      if (areaGlideRafId !== null) {
        cancelAnimationFrame(areaGlideRafId);
        areaGlideRafId = null;
      }
      areaGlideLastTs = null;
      areaGlideDisplay = Number(areaRange.value);
      areaGlideTarget = areaGlideDisplay;
    }

    function areaGlideStep(ts) {
      if (areaGlideLastTs === null) areaGlideLastTs = ts;
      const dt = Math.min(ts - areaGlideLastTs, 48);
      areaGlideLastTs = ts;

      const diff = areaGlideTarget - areaGlideDisplay;
      if (Math.abs(diff) < 0.05) {
        areaGlideDisplay = areaGlideTarget;
        areaRange.value = Math.round(areaGlideDisplay);
        updateAreaFill();
        areaGlideRafId = null;
        areaGlideLastTs = null;
        pulseAreaValue();
        return;
      }

      const factor = 1 - Math.exp(-dt / AREA_GLIDE_TIME_CONSTANT);
      areaGlideDisplay += diff * factor;
      areaRange.value = areaGlideDisplay;
      updateAreaFill();
      areaGlideRafId = requestAnimationFrame(areaGlideStep);
    }

    function glideAreaTo(value) {
      areaGlideTarget = Math.min(100, Math.max(1, value));

      // Интерполяцию пропускаем только по явному системному prefers-reduced-motion —
      // сама анимация числового значения не требует layout/paint и не стоит того,
      // чтобы гасить её эвристикой про слабое железо
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        areaGlideDisplay = areaGlideTarget;
        areaRange.value = Math.round(areaGlideDisplay);
        updateAreaFill();
        return;
      }

      if (areaGlideRafId === null) {
        areaGlideLastTs = null;
        areaGlideRafId = requestAnimationFrame(areaGlideStep);
      }
    }

    // --- Ручной ввод площади: можно не только тянуть ползунок, но и вписать число ---
    areaValue.addEventListener('input', () => {
      const raw = areaValue.value;
      if (raw === '') return; // не мешаем стирать поле перед вводом нового числа
      const num = Number(raw);
      if (Number.isNaN(num)) return;
      // Поле ввода не перезаписываем на каждый символ (иначе сбивался бы курсор),
      // а ползунок теперь не прыгает мгновенно, а плавно доезжает до значения —
      // не зажимаем num в диапазон здесь заранее: glideAreaTo сама делает clamp,
      // а само число в поле остаётся как напечатано, пока не потеряет фокус.
      glideAreaTo(Math.round(num));
    });

    areaValue.addEventListener('blur', () => {
      let num = Number(areaValue.value);
      if (Number.isNaN(num) || areaValue.value === '') num = Number(areaRange.value) || 1;
      num = Math.min(100, Math.max(1, Math.round(num)));
      areaValue.value = num;
      glideAreaTo(num);
    });
    /* !!! КОНЕЦ ЗОНЫ "ПОЛЗУНОК ПЛОЩАДИ, НЕ ТРОГАТЬ БЕЗ РАЗРЕШЕНИЯ" !!! */

    /* ---------- Шаги 2 и 3: карточки-опции ---------- */
    document.querySelectorAll('.quiz__option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.group;
        const value = btn.dataset.value;

        document.querySelectorAll(`.quiz__option[data-group="${group}"]`).forEach((opt) => {
          opt.classList.toggle('is-selected', opt === btn);
        });
        state[group] = value;

        const validationEl = group === 'texture' ? textureValidation : lightingValidation;
        if (validationEl) validationEl.classList.remove('is-visible');
      });
    });

    /* ---------- Расчёт итоговой стоимости ---------- */
    function calculatePrice() {
      const area = Number(areaRange.value) || 1;
      const texture = state.texture || 'mat';
      const lighting = state.lighting || 'chandelier';
      const pricePerM2 = TEXTURE_PRICE[texture] + LIGHTING_ADDON[lighting];
      return Math.round((area * pricePerM2) / 100) * 100;
    }

    function renderResult() {
      const total = calculatePrice();
      resultValue.textContent = total.toLocaleString('ru-RU') + ' ₽';

      if (recapEl) {
        const area = Number(areaRange.value) || 1;
        const texture = TEXTURE_LABEL[state.texture || 'mat'];
        const lighting = LIGHTING_LABEL[state.lighting || 'chandelier'];
        recapEl.innerHTML = [
          `<span class="quiz__recap-chip">${area} м²</span>`,
          `<span class="quiz__recap-chip">${texture}</span>`,
          `<span class="quiz__recap-chip">${lighting}</span>`
        ].join('');
      }
    }

    /* ---------- Переключение шагов ---------- */
    // Раньше .quiz__steps был grid-контейнером с шагами, наложенными друг
    // на друга (grid-area: 1/1) — это давало плавный кроссфейд без прыжка,
    // но высота ячейки грида считается по САМОМУ высокому из всех шагов
    // одновременно (даже у скрытых через opacity/visibility — grid всё
    // равно учитывает их intrinsic-размер). На телефоне это и оборачивалось
    // в тот самый "шаг 1 — просто ползунок, а под ним пустота высотой в
    // шаг 4 с формой". Теперь шаги позиционируются absolute (не влияют на
    // высоту контейнера сами по себе), а высоту .quiz__steps выставляем
    // явно под конкретно активный шаг и анимируем через CSS-transition —
    // кроссфейд остаётся плавным, но карточка "дышит" по контенту.
    function syncStepsHeight(skipTransition) {
      const activeStep = steps[currentStep - 1];
      if (!activeStep) return;
      if (skipTransition) {
        quizStepsTrack.style.transition = 'none';
        quizStepsTrack.style.height = activeStep.scrollHeight + 'px';
        // форсируем reflow, чтобы браузер применил height без transition,
        // прежде чем мы вернём transition обратно для следующих переключений
        void quizStepsTrack.offsetHeight;
        quizStepsTrack.style.transition = '';
      } else {
        quizStepsTrack.style.height = activeStep.scrollHeight + 'px';
      }
    }

    function validateStep(step) {
      if (step === 2 && !state.texture) {
        if (textureValidation) textureValidation.classList.add('is-visible');
        shake(document.querySelector('.quiz__step[data-step="2"]'));
        syncStepsHeight();
        return false;
      }
      if (step === 3 && !state.lighting) {
        if (lightingValidation) lightingValidation.classList.add('is-visible');
        shake(document.querySelector('.quiz__step[data-step="3"]'));
        syncStepsHeight();
        return false;
      }
      return true;
    }

    function goToStep(step) {
      currentStep = step;

      // Отмечаем текущий шаг на самой карточке — используется в CSS, чтобы
      // показать ссылку на подробный калькулятор только на 1-м шаге
      // (см. .quiz__calc-link в style.css).
      if (quizCardEl) quizCardEl.dataset.step = String(step);

      steps.forEach((el) => {
        el.classList.toggle('is-active', Number(el.dataset.step) === step);
      });

      // Важно: сначала наполняем шаг 4 контентом (цена + чипы recap), и только
      // ПОТОМ меряем scrollHeight. Раньше было наоборот — высота фиксировалась
      // JS'ом до того, как renderResult() дописывал recap-чипы в разметку,
      // из-за чего overflow:hidden обрезал и сам расчёт, и всё, что ниже
      // (кнопку отправки и т.д.) на мобильных.
      if (step === TOTAL_STEPS) renderResult();
      syncStepsHeight();

      progressSteps.forEach((el) => {
        const n = Number(el.dataset.progressStep);
        el.classList.toggle('is-done', n < step);
        el.classList.toggle('is-active', n === step);
      });
      if (progressLabel) progressLabel.textContent = `Шаг ${step} из ${TOTAL_STEPS}`;

      nav.dataset.hideBack = step === 1 ? 'true' : 'false';
      nav.dataset.hideNext = step === TOTAL_STEPS ? 'true' : 'false';

      // На последнем шаге чуть подскраливаем страницу вниз, чтобы кнопка
      // отправки сразу попадала в зону видимости — не нужно доскролливать
      // руками. Ждём конца transition высоты (.38s + запас), иначе меряем
      // позицию кнопки ещё по "старой", не выросшей высоте контейнера.
      if (step === TOTAL_STEPS) {
        window.setTimeout(() => nudgeStep4IntoView(), 420);
      }
    }

    // Скроллит страницу вниз ровно настолько, чтобы кнопка отправки стала
    // видна (плюс небольшой отступ) — не наверх, не "прыжком" в центр экрана,
    // а именно маленький докрут, если кнопка сейчас ниже нижнего края экрана.
    // Раньше нюдж только "доскролливал вниз", если кнопка обрезана снизу —
    // но если карточка квиза уже была прокручена НИЖЕ верхнего края экрана
    // (человек долистал вглубь квиза), одного скролла вниз не хватало, чтобы
    // весь квадрат карточки поместился в кадр — верх карточки всё равно
    // оставался обрезан сверху. Теперь считаем допустимый диапазон сдвига
    // так, чтобы одновременно поместились и верх, и низ карточки (если это
    // вообще физически возможно при данной высоте экрана); если карточка
    // целиком выше экрана не влезает — выравниваем по верхнему краю, чтобы
    // был виден хотя бы старт (заголовок, степпер), а не серединный обрубок.
    function nudgeStep4IntoView() {
      const target = quizCardEl || submitBtn;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const margin = 20;
      const viewH = window.innerHeight;

      // Сдвиг delta > 0 — скроллим страницу ВНИЗ (контент уезжает вверх по экрану)
      // Валидный диапазон: не даём верху уйти выше margin, не даём низу уйти ниже (viewH-margin)
      const maxDelta = rect.top - margin;                 // больше — верх карточки уедет за экран
      const minDelta = rect.bottom - (viewH - margin);     // меньше — низ карточки останется обрезан

      let delta = 0;
      if (minDelta > maxDelta) {
        // Карточка целиком не влезает — приоритет видимости верха
        delta = maxDelta;
      } else {
        delta = clampNum(0, minDelta, maxDelta);
      }

      if (Math.abs(delta) > 1) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollBy({ top: delta, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }

    function clampNum(value, min, max) {
      return Math.min(max, Math.max(min, value));
    }

    nextBtn.addEventListener('click', () => {
      if (!validateStep(currentStep)) return;
      if (currentStep < TOTAL_STEPS) goToStep(currentStep + 1);
    });

    backBtn.addEventListener('click', () => {
      if (currentStep > 1) goToStep(currentStep - 1);
    });

    goToStep(1);
    syncStepsHeight(true); // первая простановка высоты — без анимации, чтобы не "дёргалось" при загрузке

    // Высота активного шага может смениться и без переключения шага (например,
    // при смене ориентации экрана текст переносится иначе) — пересчитываем
    // с тем же rAF-троттлингом, что и у слайдера "до/после" выше
    let quizResizeRafId = null;
    window.addEventListener('resize', () => {
      if (quizResizeRafId !== null) return;
      quizResizeRafId = requestAnimationFrame(() => {
        quizResizeRafId = null;
        syncStepsHeight(true);
      });
    });

    /* ---------- Шаг 4: маска номера телефона + фейковая отправка формы ---------- */
    attachPhoneMask(phoneInput, () => {
      if (phoneValidation) phoneValidation.classList.remove('is-visible');
      syncStepsHeight();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (submitBtn.classList.contains('is-loading') || submitBtn.classList.contains('is-success')) return;

      // Антиспам: тихо блокируем, не показывая боту, что именно его выдало
      if (isLikelyBotSubmit(form, quizFormRenderedAt)) return;

      if (!phoneInput || !isValidRuPhone(phoneInput.value)) {
        if (phoneInput) {
          phoneInput.classList.add('is-invalid');
          shake(phoneInput.closest('.quiz__phone-field'));
        }
        if (phoneValidation) phoneValidation.classList.add('is-visible');
        syncStepsHeight();
        return;
      }

      // Имитация AJAX-отправки заявки
      submitBtn.classList.add('is-loading');

      setTimeout(() => {
        submitBtn.classList.remove('is-loading');
        submitBtn.classList.add('is-success');
        form.classList.add('is-submitted');
        if (phoneInput) phoneInput.disabled = true;
        if (successNote) successNote.classList.add('is-visible');
        nav.dataset.hideBack = 'true';
        syncStepsHeight();
      }, 1400);
    });
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 4.5: Отдельная форма заявки ("Как мы работаем" → форма)
     Короткая форма вне квиза: имя + телефон. Использует те же общие хелперы
     маски телефона (formatRuPhone/isValidRuPhone/attachPhoneMask), что и
     квиз — см. блок "ОБЩИЙ ХЕЛПЕР" выше.

     ЗАГОТОВКА ПОД БЭКЕНД: сейчас отправка полностью имитируется на фронте
     (setTimeout + смена состояний кнопки), реального запроса на сервер нет.
     Валидация и UI-состояния (загрузка/успех/ошибка) уже рабочие "из коробки" —
     чтобы подключить реальную отправку, нужно заменить только блок
     "ИМИТАЦИЯ ОТПРАВКИ" внутри на настоящий fetch() к своему бэкенду или
     сервису форм, оставив всё остальное как есть.
     ------------------------------------------------------------------------ */
  function initLeadForm() {
    const form = document.getElementById('leadForm');
    const nameInput = document.getElementById('leadName');
    const phoneInput = document.getElementById('leadPhone');
    const phoneValidation = document.getElementById('leadPhoneValidation');
    const submitBtn = document.getElementById('leadSubmit');
    const successNote = document.getElementById('leadSuccessNote');
    if (!form || !phoneInput || !submitBtn) return;

    const leadFormRenderedAt = performance.now();

    function shake(el) {
      if (!el) return;
      el.classList.remove('is-shake');
      void el.offsetWidth; // форсируем reflow для повторного запуска анимации
      el.classList.add('is-shake');
    }

    attachPhoneMask(phoneInput, () => {
      if (phoneValidation) phoneValidation.classList.remove('is-visible');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (submitBtn.classList.contains('is-loading') || submitBtn.classList.contains('is-success')) return;

      if (isLikelyBotSubmit(form, leadFormRenderedAt)) return;

      if (!isValidRuPhone(phoneInput.value)) {
        phoneInput.classList.add('is-invalid');
        shake(phoneInput);
        if (phoneValidation) phoneValidation.classList.add('is-visible');
        return;
      }

      submitBtn.classList.add('is-loading');

      /* ---------- ИМИТАЦИЯ ОТПРАВКИ (заменить на реальный fetch к бэкенду) ----------
         Пример того, чем в будущем можно заменить setTimeout ниже:

         fetch('/api/lead', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json' },
           body: JSON.stringify({ name: nameInput.value, phone: phoneInput.value })
         })
           .then((res) => { if (!res.ok) throw new Error('bad response'); return onSuccess(); })
           .catch(() => onError());
      ------------------------------------------------------------------------------- */
      setTimeout(() => {
        submitBtn.classList.remove('is-loading');
        submitBtn.classList.add('is-success');
        form.classList.add('is-submitted');
        phoneInput.disabled = true;
        if (nameInput) nameInput.disabled = true;
        if (successNote) successNote.classList.add('is-visible');
      }, 1400);
    });
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 5: Точки-индикаторы свайпа галереи (Этап 3)
     На десктопе .gallery__grid — masonry (CSS columns), точки в CSS скрыты
     и модуль ничего не делает. На мобильном тот же элемент становится
     горизонтальной scroll-snap-лентой — здесь и нужен подсвет активной точки.
     IntersectionObserver с root: track сам решает, какая карточка сейчас
     "в фокусе" ленты — без ручного пересчёта scrollLeft на каждый scroll-эвент.
     ------------------------------------------------------------------------ */
  function initGalleryDots() {
    const track = document.getElementById('galleryGrid');
    const dotsWrap = document.getElementById('galleryDots');
    if (!track || !dotsWrap) return;

    const dots = Array.from(dotsWrap.querySelectorAll('.gallery__dot'));
    // Клоны первой/последней карточки (см. initGalleryLoop) не считаются —
    // иначе dots.length !== cards.length и весь модуль тихо выключался бы.
    const cards = Array.from(track.querySelectorAll('.gallery__card:not(.gallery__card--clone)'));
    if (!dots.length || !cards.length || dots.length !== cards.length) return;

    // На старых браузерах без IntersectionObserver просто оставляем первую
    // точку активной по умолчанию — сама лента при этом остаётся рабочей
    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          // Порог 0.6 — карточка должна быть видна большей частью, иначе
          // при быстром свайпе точка "мигала" бы между соседними карточками
          if (!entry.isIntersecting || entry.intersectionRatio < 0.6) return;
          const index = cards.indexOf(entry.target);
          if (index === -1) return;
          dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
        });
      },
      { root: track, threshold: 0.6 }
    );

    cards.forEach((card) => observer.observe(card));
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 5.5: Цикличная лента галереи (мобильный свайп)
     Техника "клон + бесшовный прыжок": в начало ленты кладём клон последней
     карточки, в конец — клон первой. Пока человек свайпает в пределах
     реальных карточек — обычный scroll-snap. Как только лента останавливается
     на клоне, мгновенно (без анимации, поэтому незаметно — клон визуально
     идентичен настоящей карточке) переставляем scrollLeft на настоящую
     карточку с той же картинкой. Работает только в мобильной раскладке
     (flex-лента); на десктопе (masonry columns) клоны не нужны и мешали бы
     раскладке — модуль сам следит за брейкпоинтом и добавляет/убирает клоны.
     ------------------------------------------------------------------------ */
  function initGalleryLoop() {
    const track = document.getElementById('galleryGrid');
    if (!track) return;

    const mq = window.matchMedia('(max-width: 767px)');
    // Раньше клонировалась только 1 крайняя карточка с каждой стороны.
    // Проблема: быстрый инерционный свайп (флик через несколько карточек
    // подряд) мог целиком проскочить единственный клон — и либо коррекция
    // не срабатывала (упирались в конец DOM-списка), либо срабатывала
    // прямо посреди ещё двигающейся инерции, что было видно как рывок.
    // Решение — "тройная лента": перед реальными карточками и после них
    // кладём по ПОЛНОЙ копии всего набора (не одну карточку, а весь ряд).
    // Чтобы проскочить мимо буфера, нужно было бы флик-свайпом пролететь
    // через N карточек подряд за одну инерцию — на практике такого не
    // бывает, поэтому коррекция срабатывает только когда лента реально
    // остановилась на клоне, и её не видно.
    let cloneStartGroup = []; // полная копия набора, лежит ПЕРЕД реальными
    let cloneEndGroup = [];   // полная копия набора, лежит ПОСЛЕ реальных
    let settleTimer = null;

    function realCards() {
      return Array.from(track.querySelectorAll('.gallery__card:not(.gallery__card--clone)'));
    }

    function jumpTo(card) {
      if (!card) return;
      // Намеренно НЕ scrollIntoView: если галерея сейчас вне вьюпорта (обычная
      // ситуация при инициализации на загрузке страницы), scrollIntoView
      // задел бы и вертикальный скролл ВСЕЙ страницы, чтобы "показать"
      // карточку — а нам нужно двигать только саму горизонтальную ленту.
      const trackRect = track.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const delta = (cardRect.left + cardRect.width / 2) - (trackRect.left + trackRect.width / 2);
      track.scrollLeft += delta;
    }

    function onSettle() {
      if (!cloneStartGroup.length || !cloneEndGroup.length) return;
      const real = realCards();
      if (!real.length) return;

      const trackRect = track.getBoundingClientRect();
      const centerX = trackRect.left + trackRect.width / 2;

      // Ищем карточку (включая клоны), чей центр сейчас ближе всего к центру
      // ленты — это и есть "текущая" после того, как свайп/инерция улеглись.
      const all = Array.from(track.children);
      let nearest = null;
      let nearestDist = Infinity;
      all.forEach((el) => {
        const r = el.getBoundingClientRect();
        const dist = Math.abs((r.left + r.width / 2) - centerX);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = el;
        }
      });

      // У каждого клона в data-loop-index записан индекс соответствующей
      // РЕАЛЬНОЙ карточки — прыгаем сразу на неё, независимо от того, в
      // каком именно клоне (первом или втором ряду буфера) остановились.
      if (nearest && nearest.classList.contains('gallery__card--clone')) {
        const idx = Number(nearest.dataset.loopIndex);
        if (!Number.isNaN(idx) && real[idx]) jumpTo(real[idx]);
      }
    }

    // 'scrollend' сообщает точный момент, когда браузер САМ считает скролл
    // (включая нативную инерцию свайпа на телефоне) полностью завершённым —
    // это надёжнее самодельного таймаута. Раньше подмена клона на настоящую
    // карточку иногда срабатывала по таймауту ДО того, как нативная инерция
    // iOS/Android реально погасла (у неё бывают паузы между scroll-эвентами
    // больше 120мс на излёте свайпа), и коррекцию было видно как резкий рывок
    // прямо посреди ещё идущей прокрутки.
    //
    // ВАЖНО: раньше при поддержке 'scrollend' таймаут-фолбэк отключался
    // полностью ("if (supportsScrollend) return"), и обнаружение остановки
    // ленты держалось ИСКЛЮЧИТЕЛЬНО на этом событии. Проблема в том, что
    // 'onscrollend' in window доказывает только существование свойства, а
    // не то, что событие реально прилетит после КАЖДОГО тач-свайпа с
    // инерцией — на части мобильных браузеров (старый iOS Safari,
    // встроенные webview соцсетей/мессенджеров, через которые обычно и
    // открывают такие лендинги с рекламы) scrollend после touch-скролла
    // ненадёжен и иногда не срабатывает вовсе. Если он молча не прилетел —
    // onSettle() никогда не вызывается, подмена клона на настоящую карточку
    // не происходит, и при свайпе вперёд лента просто упирается в клон в
    // конце DOM-списка и застревает — ровно тот баг "долистал до края, а
    // цикл не подхватывает, будто уткнулись в конец списка".
    // Теперь таймаут всегда работает как гарантированный фолбэк параллельно
    // со scrollend, а не только при его отсутствии — какое событие ни
    // сработает первым, второе просто отменяет ожидающий таймер, чтобы
    // onSettle не отработал дважды подряд.
    const supportsScrollend = 'onscrollend' in window;

    function onScroll() {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      // Ждём, пока лента реально остановится (конец инерции/свайпа), прежде
      // чем сверяться с клонами — дёргать scrollLeft посреди активного
      // движения тоже "сломало" бы ощущение инерции.
      settleTimer = window.setTimeout(onSettle, 160);
    }

    function onScrollEnd() {
      if (settleTimer !== null) { window.clearTimeout(settleTimer); settleTimer = null; }
      onSettle();
    }

    function makeClone(realCard, index) {
      const el = realCard.cloneNode(true);
      el.classList.add('gallery__card--clone');
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('data-reveal');
      el.removeAttribute('id');
      el.dataset.loopIndex = String(index);
      el.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      el.querySelectorAll('a, button').forEach((n) => n.setAttribute('tabindex', '-1'));
      return el;
    }

    function setup() {
      if (cloneStartGroup.length) return; // уже настроено
      const real = realCards();
      if (real.length < 2) return;

      // Клон-буфер ПЕРЕД реальными карточками — полная копия набора в том
      // же порядке, чтобы визуально лента читалась одинаково в обе стороны.
      cloneStartGroup = real.map((card, i) => makeClone(card, i));
      // Клон-буфер ПОСЛЕ реальных карточек — тоже полный набор.
      cloneEndGroup = real.map((card, i) => makeClone(card, i));

      const frag1 = document.createDocumentFragment();
      cloneStartGroup.forEach((el) => frag1.appendChild(el));
      track.insertBefore(frag1, real[0]);

      const frag2 = document.createDocumentFragment();
      cloneEndGroup.forEach((el) => frag2.appendChild(el));
      track.appendChild(frag2);

      // Стартуем на настоящей первой карточке, а не в буфере.
      jumpTo(real[0]);
      track.addEventListener('scroll', onScroll, { passive: true });
      if (supportsScrollend) track.addEventListener('scrollend', onScrollEnd, { passive: true });
    }

    function teardown() {
      if (!cloneStartGroup.length) return;
      track.removeEventListener('scroll', onScroll);
      if (supportsScrollend) track.removeEventListener('scrollend', onScrollEnd);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      cloneStartGroup.forEach((el) => el.remove());
      cloneEndGroup.forEach((el) => el.remove());
      cloneStartGroup = [];
      cloneEndGroup = [];
    }

    function syncToBreakpoint() {
      if (mq.matches) setup();
      else teardown();
    }

    syncToBreakpoint();
    if (mq.addEventListener) mq.addEventListener('change', syncToBreakpoint);
    else if (mq.addListener) mq.addListener(syncToBreakpoint); // старые Safari
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 5.7: Постепенная подгрузка изображений (lazy fade-in)
     Браузер сам решает КОГДА качать картинку с loading="lazy" — эта часть
     оптимизации уже была на месте. Здесь добавляется вторая половина: КАК
     она появляется в кадре после того, как докачалась. Пока файл летит по
     сети, под картинкой виден мягкий shimmer-плейсхолдер (см. CSS), а не
     пустое место или чужой контент, скачущий по странице. Как только браузер
     сообщает о готовности (событие load) — снимаем плейсхолдер и плавно
     проявляем сам файл. Если картинка на момент инициализации уже была в
     браузерном кэше (img.complete), событие load могло не выстрелить —
     проверяем это явно и в таком случае проявляем сразу без задержки.
     ------------------------------------------------------------------------ */
  function initLazyImageFade() {
    const images = document.querySelectorAll('img[loading="lazy"]');
    if (!images.length) return;

    function reveal(img) {
      img.classList.add('is-loaded');
      // Карточка галереи (.gallery__card) не проявляется сама по себе —
      // она получает is-loaded одновременно с фото внутри, одним кадром,
      // вместо рассинхронизированного "сначала пустая рамка, потом фото".
      const card = img.closest('.gallery__card');
      if (card) card.classList.add('is-loaded');
    }

    images.forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        // Если картинка уже в кэше, .complete истинен уже в момент инициализации —
        // добавление класса .is-loaded произошло бы в том же кадре, что и первая
        // отрисовка карточки. Браузер тогда ни разу не красит исходное скрытое
        // состояние (opacity:0 / translateY) — переходу просто не от чего
        // анимироваться, и card появляется мгновенно, будто анимации нет вовсе.
        // Два кадра requestAnimationFrame гарантируют, что скрытое состояние
        // успело отрисоваться, прежде чем класс переключит его на видимое.
        requestAnimationFrame(() => requestAnimationFrame(() => reveal(img)));
        return;
      }
      img.addEventListener('load', () => reveal(img), { once: true });
      // Если конкретное фото не смогло загрузиться — не оставляем плейсхолдер
      // мигать вечным шиммером; тег alt всё равно продолжит работать
      img.addEventListener('error', () => reveal(img), { once: true });
    });
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 5.7б: Каскадное появление карточек галереи ("эффект домино")
     Заглавная карточка (гостиная) проявляется как любой другой блок сайта —
     обычным fade-up, один в один с [data-reveal]. Остальные карточки
     появляются не по одной слева направо, а целыми рядами разом — весь
     первый этаж (спальня, кухня, офис) одной синхронной анимацией, чуть
     позже весь второй этаж (прихожая, детская) — тоже одной синхронной
     анимацией. Это читается как два чётких "захода", а не как рассыпающаяся
     по одной карточке очередь.

     Удар передаётся так же по этажам, но не в одну и ту же цель:
       — когда приземляется первый этаж, гостиная получает свой единственный
         прямой импульс (сильный);
       — когда приземляется второй этаж (прихожая, детская), напрямую бьёт
         не гостиную, а стоящие прямо над ним спальню и кухню — и лишь
         через них к гостиной доходит уже ослабленное эхо этого толчка,
         небольшой, едва заметный отскок.
     Итого на гостиную приходится ровно два импульса за весь каскад (прямой
     и эхо), на спальню и кухню — по одному. Сама "отдача" — простой подъём
     и плавный возврат, без сжатия/растяжения (см. galleryCardImpact в CSS).

     Только для десктопной masonry-раскладки — на мобильной ленте карточки
     лежат в ряд, а не друг над другом, поэтому эффекта "верхняя карточка
     держит удар нижней" там нет и быть не должно (см. isMobileLayout ниже).

     Запускается один раз через IntersectionObserver, как только сетка
     галереи попадает в область просмотра.
     ------------------------------------------------------------------------ */
  function initGalleryCascade() {
    const grid = document.getElementById('galleryGrid');
    if (!grid) return;

    const cards = Array.from(grid.querySelectorAll('.gallery__card:not(.gallery__card--clone)'));
    if (!cards.length) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // На мобильном .gallery__grid — не masonry-сетка, а горизонтальная
    // scroll-snap-лента (см. initGalleryLoop): карточки лежат в один ряд
    // бок о бок, а не друг над другом по колонкам. Весь смысл "бильярдного"
    // импакта — в том, что нижняя карточка колонки визуально ударяет по
    // верхней при приземлении; на ленте колонок просто нет, поэтому эффект
    // там ничего не иллюстрирует, только зря дёргает transform на карточках
    // прямо во время свайпа. На мобильном — обычное появление по фейду,
    // как и при prefers-reduced-motion.
    const isMobileLayout = window.matchMedia('(max-width: 767px)').matches;

    function showInstantly() {
      cards.forEach((card) => card.classList.add('gallery__card--visible'));
    }

    if (reduceMotion || isMobileLayout || !('IntersectionObserver' in window)) {
      showInstantly();
      return;
    }

    // Ждём готовности конкретной фотографии, прежде чем проигрывать анимацию
    // появления её карточки — иначе можно "уронить" на экран пустой
    // плейсхолдер, который потом ещё и подменится картинкой (тот самый баг
    // с рассинхроном, который initLazyImageFade уже решает для самого фото).
    function whenImageReady(img) {
      return new Promise((resolve) => {
        if (!img) { resolve(); return; }
        if (img.complete && img.naturalWidth > 0) {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          return;
        }
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    }

    const CASCADE_START_DELAY = 260; // мс — пауза после заглавной карточки, прежде чем полетят остальные
    const ROW_SETTLE_DELAY = 220;    // мс — пауза после появления ряда в кадре перед синхронным приземлением
    const IMPACT_DELAY = 260;        // мс — пауза после приземления ряда перед импульсом на соседей сверху
    const ECHO_DELAY = 140;          // мс — доп. пауза перед тем, как ослабленное эхо дойдёт от спальни/кухни до гостиной

    // Два уровня отдачи: сильная — для карточки, в которую реально
    // "врезались" сверху; мягкая — для эха, дошедшего до гостиной через
    // промежуточную карточку.
    const IMPACT_LIFT_STRONG = '-10px';
    const IMPACT_LIFT_SOFT = '-5px';

    function triggerImpact(card, lift) {
      card.style.setProperty('--impact-lift', lift);
      card.classList.remove('gallery__card--impact');
      void card.offsetWidth; // форсируем reflow для повторного запуска keyframe-анимации
      card.classList.add('gallery__card--impact');
      // Снимаем класс сразу по окончании анимации — иначе на карточке
      // навсегда остаётся выигрывающее в каскаде свойство `animation`,
      // и следующий вызов triggerImpact на неё же (если такой случится)
      // не сможет переиграть keyframe заново тем же самым reflow-трюком
      // так же надёжно, как с чистого листа.
      //
      // ВАЖНО: вместе с --impact снимаем и --drop. Оба класса задают
      // свойство `animation`, и если оставить --drop висеть дальше, то в
      // момент снятия --impact у элемента animation-name переключится
      // обратно на galleryCardDrop — а это СМЕНА значения animation-name,
      // которую браузер трактует как запуск новой анимации с нулевого
      // кадра. Нулевой кадр galleryCardDrop — opacity:0 и translateY(64px)
      // — то есть карточка на миг "телепортируется" за экран и падает
      // заново, будто появилась с нуля. Именно это и был баг с третьим
      // "фантомным" появлением спальни/кухни после удара от соседа.
      // --visible к этому моменту уже держит финальный вид карточки без
      // всякого `animation`, поэтому снять --drop тут полностью безопасно.
      card.addEventListener('animationend', function handler(e) {
        if (e.animationName === 'galleryCardImpact') {
          card.classList.remove('gallery__card--impact', 'gallery__card--drop');
          card.removeEventListener('animationend', handler);
        }
      });
    }

    function dropCard(card) {
      // См. комментарий у самого класса в CSS: --visible идёт вместе с
      // --drop не для собственной анимации (её тут перебивает keyframe-
      // анимация --drop), а как страховка, чтобы --impact на этой же
      // карточке позже не откатил opacity/transform к скрытому базовому
      // состоянию.
      card.classList.add('gallery__card--visible', 'gallery__card--drop');
    }

    const [first, спальня, прихожая, кухня, детская, офис] = cards;

    let row1Fired = false;
    let row2Fired = false;

    // Первый этаж (спальня, кухня, офис) — общий каскад по одному триггеру
    // входа всей сетки в область просмотра. Раньше карточки прилетали по
    // одной слева направо со сдвигом (CASCADE_STEP) — теперь все три
    // ждут докачки своих фото и приземляются ОДНОВРЕМЕННО, одной
    // синхронной анимацией, а не поочерёдно. Как только они приземлились —
    // гостиная получает свой единственный прямой импульс за первый этаж.
    function runFirstRowCascade() {
      whenImageReady(first.querySelector('img')).then(() => {
        first.classList.add('gallery__card--visible');
      });

      const firstRow = [спальня, кухня, офис].filter(Boolean);
      Promise.all(firstRow.map((card) => whenImageReady(card.querySelector('img')))).then(() => {
        window.setTimeout(() => {
          firstRow.forEach((card) => dropCard(card)); // синхронное приземление всего ряда разом
          if (!row1Fired) {
            row1Fired = true;
            window.setTimeout(() => triggerImpact(first, IMPACT_LIFT_STRONG), IMPACT_DELAY);
          }
        }, CASCADE_START_DELAY);
      });
    }

    // Второй этаж (прихожая, детская) — один общий наблюдатель на обе
    // карточки: как только любая из них показывается при прокрутке, обе
    // приземляются вместе, одной синхронной анимацией (а не по отдельности
    // со своим собственным таймингом). Удар от их приземления бьёт не
    // гостиную напрямую, а стоящие прямо над ними спальню и кухню — и лишь
    // затем, ослабленным эхом, доходит до гостиной.
    function watchRow2() {
      const row2 = [прихожая, детская].filter(Boolean);
      if (!row2.length) return;

      const row2Observer = new IntersectionObserver(
        (entries, obs) => {
          const anyVisible = entries.some((entry) => entry.isIntersecting);
          if (!anyVisible || row2Fired) return;
          row2Fired = true;
          obs.disconnect();

          Promise.all(row2.map((card) => whenImageReady(card.querySelector('img')))).then(() => {
            window.setTimeout(() => {
              row2.forEach((card) => dropCard(card)); // синхронное приземление всего ряда разом
              window.setTimeout(() => {
                if (спальня) triggerImpact(спальня, IMPACT_LIFT_STRONG);
                if (кухня) triggerImpact(кухня, IMPACT_LIFT_STRONG);
                window.setTimeout(() => triggerImpact(first, IMPACT_LIFT_SOFT), ECHO_DELAY);
              }, IMPACT_DELAY);
            }, ROW_SETTLE_DELAY);
          });
        },
        { threshold: 0.35, rootMargin: '0px 0px -10% 0px' }
      );
      row2.forEach((card) => row2Observer.observe(card));
    }

    function runCascade() {
      runFirstRowCascade();
      watchRow2();
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          runCascade();
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.2, rootMargin: '0px 0px -10% 0px' }
    );
    observer.observe(grid);
  }


  /* ------------------------------------------------------------------------
     МОДУЛЬ 5.8: FAQ-аккордеон
     Раньше раскрытие держалось на нативном <details>/<summary> и CSS-
     селекторе [open] — в части браузеров анимация grid-template-rows
     срабатывала непредсказуемо (то плавно, то мгновенным скачком). Кнопка +
     явный класс .is-open убирают эту зависимость от того, как конкретный
     браузер обрабатывает <details> внутри — переключение состояния теперь
     полностью в наших руках и работает одинаково каждый раз.
     ------------------------------------------------------------------------ */
  function initFaqAccordion() {
    const items = document.querySelectorAll('.faq__item');
    if (!items.length) return;

    items.forEach((item) => {
      const question = item.querySelector('.faq__question');
      if (!question) return;

      question.addEventListener('click', () => {
        const isOpen = item.classList.toggle('is-open');
        question.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
    });
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 6: Появление блоков при скролле
     Работает с любым элементом с атрибутом [data-reveal] — CSS уже описывает
     скрытое/видимое состояние и переход, здесь только переключаем класс
     в момент первого попадания элемента во вьюпорт. Один раз сработавший
     элемент снимается с наблюдения (unobserve) — не нужно продолжать
     тратить циклы на то, что уже показано и не скроется обратно.
     ------------------------------------------------------------------------ */
  function initScrollReveal() {
    const items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!('IntersectionObserver' in window) || reduceMotion) {
      // Без rAF-анимаций смысла ждать скролл нет — сразу показываем всё
      items.forEach((el) => el.classList.add('is-visible'));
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
      { threshold: 0.16, rootMargin: '0px 0px -8% 0px' }
    );

    items.forEach((el) => observer.observe(el));
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 9: Индикатор прогресса прокрутки
     Тонкая полоска под верхним краем экрана, растущая слева направо по мере
     чтения страницы — просто пишет процент в CSS-переменную --scroll-
     progress на <html>, а саму отрисовку/цвет/свечение полностью отдаёт
     CSS (см. .scroll-progress в style.css). Троттлинг через rAF, чтобы
     частые события скролла не считали в scroll-обработчике саму раскладку
     на каждый пиксель.
     ------------------------------------------------------------------------ */
  function initScrollProgress() {
    const root = document.documentElement;
    let rafId = null;

    function update() {
      rafId = null;
      const scrollTop = window.scrollY || root.scrollTop;
      const maxScroll = (document.body.scrollHeight || root.scrollHeight) - window.innerHeight;
      const percent = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)) : 0;
      root.style.setProperty('--scroll-progress', percent.toFixed(2));
    }

    function onScroll() {
      if (rafId === null) rafId = requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 10: Статус графика работы (hero)
     Расписание: пн–вс, 8:00–22:00 по локальному времени браузера клиента.
     Раньше было только 2 состояния (открыто / закрыто), а закрытое состояние
     ещё и называло конкретное время открытия ("перезвоним с 8:00") — читается
     сухо и бюрократично. Теперь 4 состояния с простым разговорным текстом,
     и кружок-индикатор реагирует на каждое по-своему: ровный (открыто),
     мягко пульсирующий тёплым (скоро закроемся / скоро откроемся — то самое
     "уже почти" ощущение), приглушённый статичный (закрыто). Перепроверяет
     раз в минуту, чтобы статус не "застревал" на устаревшем значении у тех,
     кто держит вкладку открытой на границе рабочего окна.
     ------------------------------------------------------------------------ */
  function initWorkStatus() {
    const heroEl = document.getElementById('heroStatus');
    const heroTextEl = document.getElementById('heroStatusText');
    if (!heroEl) return;

    const OPEN_FROM = 8;
    const OPEN_TO = 22;
    const SOON_WINDOW_MIN = 60; // "скоро" — за час до границы

    function update() {
      const now = new Date();
      const minutesNow = now.getHours() * 60 + now.getMinutes();
      const openFromMin = OPEN_FROM * 60;
      const openToMin = OPEN_TO * 60;

      const isOpen = minutesNow >= openFromMin && minutesNow < openToMin;
      let state, text;

      if (isOpen) {
        const minsToClose = openToMin - minutesNow;
        if (minsToClose <= SOON_WINDOW_MIN) {
          state = 'closing-soon';
          text = 'Скоро закроемся';
        } else {
          state = 'open';
          text = 'Открыто';
        }
      } else {
        // Минут до открытия — с учётом перехода через полночь
        const minsToOpen = minutesNow < openFromMin
          ? openFromMin - minutesNow
          : (24 * 60 - minutesNow) + openFromMin;
        if (minsToOpen <= SOON_WINDOW_MIN) {
          state = 'opening-soon';
          text = 'Скоро откроемся';
        } else {
          state = 'closed';
          text = 'Закрыто';
        }
      }

      heroEl.classList.remove('is-open', 'is-closed', 'is-closing-soon', 'is-opening-soon');
      heroEl.classList.add(`is-${state}`);
      if (heroTextEl) heroTextEl.textContent = text;
    }

    update();
    setInterval(update, 60000);
  }

  /* ------------------------------------------------------------------------
     МОДУЛЬ 11: Сезонный баннер
     Показывается, если пользователь не закрывал его последние 7 дней.
     Крестик пишет метку времени закрытия в localStorage.
     ------------------------------------------------------------------------ */
  function initSeasonBanner() {
    const banner = document.getElementById('seasonBanner');
    const closeBtn = document.getElementById('seasonBannerClose');
    if (!banner) return;

    const STORAGE_KEY = 'seasonBannerClosedAt';
    const SNOOZE_DAYS = 7;
    const SNOOZE_MS = SNOOZE_DAYS * 24 * 60 * 60 * 1000;

    let closedAt = null;
    try {
      closedAt = Number(localStorage.getItem(STORAGE_KEY));
    } catch (e) {
      closedAt = null;
    }

    const shouldShow = !closedAt || (Date.now() - closedAt) > SNOOZE_MS;
    if (shouldShow) banner.classList.add('is-visible');

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        banner.classList.remove('is-visible');
        try {
          localStorage.setItem(STORAGE_KEY, String(Date.now()));
        } catch (e) {
          /* localStorage недоступен — баннер просто закроется до перезагрузки страницы */
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     ЛЕНТА ПАРТНЁРОВ — пауза по тапу на тач-устройствах
     (:hover не работает на телефонах, поэтому лента крутится без остановки —
     даём возможность тапнуть по ленте и рассмотреть названия)
     ------------------------------------------------------------------------ */
  function initPartnersMarquee() {
    const marquee = document.querySelector('.partners__marquee');
    if (!marquee) return;

    const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;

    // На тач-устройствах тап по ленте ставит её на паузу — иначе названия
    // не успеваешь прочитать. На десктопе пауза уже включена через :hover
    // в CSS, отдельный тап не нужен.
    marquee.addEventListener('click', (e) => {
      if (!isTouch) return;
      // Если тап пришёлся на плашку партнёра — им займётся тултип ниже,
      // а не пауза всей ленты.
      if (e.target.closest('.partners__item')) return;
      marquee.classList.toggle('is-paused');
    });

    // Подсказка "чем занимается поставщик" — тот же паттерн, что и
    // глоссарий в калькуляторе (см. calculator.js: initGlossaryTooltips):
    // один общий элемент с position:fixed на весь документ. Наведение —
    // на десктопе, тап — на телефоне (повторный тап/тап вне — закрывает).
    const items = marquee.querySelectorAll('.partners__item[data-partner-info]');
    if (!items.length) return;

    const tooltip = document.createElement('div');
    tooltip.className = 'partners-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    document.body.appendChild(tooltip);

    let openItem = null;

    function position(item) {
      const rect = item.getBoundingClientRect();
      tooltip.style.visibility = 'hidden';
      tooltip.classList.add('is-visible');
      const tRect = tooltip.getBoundingClientRect();

      let left = rect.left + rect.width / 2 - tRect.width / 2;
      left = Math.max(12, Math.min(left, window.innerWidth - tRect.width - 12));

      const spaceAbove = rect.top;
      const showBelow = spaceAbove < tRect.height + 16;
      const top = showBelow ? rect.bottom + 10 : rect.top - tRect.height - 10;
      tooltip.dataset.side = showBelow ? 'bottom' : 'top';

      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
      tooltip.style.setProperty('--partners-arrow-x', (rect.left + rect.width / 2 - left) + 'px');
      tooltip.style.visibility = '';
    }

    function show(item) {
      openItem = item;
      tooltip.textContent = item.dataset.partnerInfo;
      item.classList.add('is-open');
      position(item);
      tooltip.classList.add('is-visible');
    }

    function hide() {
      if (openItem) openItem.classList.remove('is-open');
      openItem = null;
      tooltip.classList.remove('is-visible');
    }

    marquee.addEventListener('mouseover', (e) => {
      if (isTouch) return;
      const item = e.target.closest('.partners__item');
      if (item) show(item);
    });
    marquee.addEventListener('mouseout', (e) => {
      if (isTouch) return;
      const item = e.target.closest('.partners__item');
      if (item && item === openItem) hide();
    });

    marquee.addEventListener('click', (e) => {
      const item = e.target.closest('.partners__item');
      if (!item) return;
      e.stopPropagation();
      if (openItem === item) { hide(); } else { show(item); }
    });

    document.addEventListener('click', (e) => {
      if (!openItem) return;
      if (!e.target.closest('.partners__item')) hide();
    });

    window.addEventListener('scroll', () => { if (openItem) position(openItem); }, true);
    window.addEventListener('resize', () => { if (openItem) position(openItem); });
  }

  /* ------------------------------------------------------------------------
     ИНИЦИАЛИЗАЦИЯ
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initBeforeAfterSlider();
    initSmoothScrollCTA();
    initSalesTooltips();
    initQuizCalculator();
    initLeadForm();
    initGalleryDots();
    initGalleryLoop();
    initLazyImageFade();
    initGalleryCascade();
    initFaqAccordion();
    initScrollReveal();
    initScrollProgress();
    initWorkStatus();
    initSeasonBanner();
    initPartnersMarquee();
  });
})();
