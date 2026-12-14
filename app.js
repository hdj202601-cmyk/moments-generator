(() => {
  "use strict";

  const DATA = window.MOUTH_DATA;

  function installStaticFallback() {
    const button = document.getElementById("generateBtn");
    if (!button) {
      return;
    }
    button.addEventListener("click", () => {
      let detail = "";
      const input = document.getElementById("detailInput");
      if (input && input.value) {
        detail = String(input.value).trim().slice(0, 16);
      }
      const moment = detail ? `在${detail}的这一刻` : "今天这一刻";
      const texts = [
        `✨ ${moment}，也很值得被好好记住。`,
        "💫 把普通的日子过成喜欢的样子，就已经很厉害啦。",
        "生活不必时时高光，认真感受的每个瞬间都算数。"
      ];
      const section = document.getElementById("resultSection");
      const track = document.getElementById("resultTrack");
      const meta = document.getElementById("resultMeta");
      if (!section || !track) {
        return;
      }
      if (meta) {
        meta.textContent = "日常 × 兜底文案";
      }
      section.hidden = false;
      while (track.firstChild) {
        track.removeChild(track.firstChild);
      }
      texts.forEach((text) => {
        const card = document.createElement("article");
        card.className = "result-card is-current is-ready";
        const paragraph = document.createElement("p");
        paragraph.className = "card-text";
        paragraph.textContent = text;
        card.appendChild(paragraph);
        track.appendChild(card);
      });
      try {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (error) {
        section.scrollIntoView(true);
      }
      const toast = document.getElementById("toast");
      if (toast) {
        toast.textContent = "已生成 3 条文案 ✨";
        toast.classList.add("is-visible");
        window.setTimeout(() => toast.classList.remove("is-visible"), 2300);
      }
    });
  }

  if (!DATA) {
    console.error("Missing MOUTH_DATA; using static fallback");
    installStaticFallback();
    return;
  }

  const { scenes, styles, templates, defaults, layoutPresets } = DATA;
  const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
  const styleById = new Map(styles.map((style) => [style.id, style]));
  const STORAGE_KEYS = {
    favorites: "pengyouquan-zuiti:favorites:v1",
    history: "pengyouquan-zuiti:history:v1"
  };
  const MAX_HISTORY = 30;
  const MAX_FAVORITES = 100;
  const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const THEME_KEYS = ["bg", "text", "accent", "soft", "subtext", "border"];
  const FALLBACK_TAGS = ["#日常碎片", "#生活记录", "#朋友圈文案"];
  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : { matches: false };
  let graphemeSegmenter = null;
  try {
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      graphemeSegmenter = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });
    }
  } catch (error) {
    graphemeSegmenter = null;
  }

  const el = {
    appShell: document.getElementById("appShell"),
    sceneScroller: document.getElementById("sceneScroller"),
    styleGrid: document.getElementById("styleGrid"),
    detailInput: document.getElementById("detailInput"),
    detailCount: document.getElementById("detailCount"),
    detailHelp: document.getElementById("detailHelp"),
    generateBtn: document.getElementById("generateBtn"),
    resultSection: document.getElementById("resultSection"),
    resultMeta: document.getElementById("resultMeta"),
    resultTrack: document.getElementById("resultTrack"),
    resultDots: document.getElementById("resultDots"),
    slideCount: document.getElementById("slideCount"),
    prevBtn: document.getElementById("prevBtn"),
    nextBtn: document.getElementById("nextBtn"),
    resultActions: document.getElementById("resultActions"),
    copyBtn: document.getElementById("copyBtn"),
    refreshBtn: document.getElementById("refreshBtn"),
    favBtn: document.getElementById("favBtn"),
    favIcon: document.getElementById("favIcon"),
    favLabel: document.getElementById("favLabel"),
    posterBtn: document.getElementById("posterBtn"),
    favoritesView: document.getElementById("view-favorites"),
    historyView: document.getElementById("view-history"),
    favoritesList: document.getElementById("favoritesList"),
    favoritesEmpty: document.getElementById("favoritesEmpty"),
    favoritesCount: document.getElementById("favoritesCount"),
    historyList: document.getElementById("historyList"),
    historyEmpty: document.getElementById("historyEmpty"),
    clearHistoryBtn: document.getElementById("clearHistoryBtn"),
    tabbar: document.querySelector(".tabbar"),
    favTabCount: document.getElementById("favTabCount"),
    historyTabCount: document.getElementById("historyTabCount"),
    toast: document.getElementById("toast"),
    srLive: document.getElementById("srLive"),
    posterDialog: document.getElementById("posterDialog"),
    posterCanvas: document.getElementById("posterCanvas"),
    layoutSwitcher: document.getElementById("layoutSwitcher"),
    photoInput: document.getElementById("photoInput"),
    removePhotoBtn: document.getElementById("removePhotoBtn"),
    downloadBtn: document.getElementById("downloadBtn"),
    posterHint: document.querySelector(".poster-hint"),
    eggDialog: document.getElementById("eggDialog"),
    eggWriteBtn: document.getElementById("eggWriteBtn"),
    clearDialog: document.getElementById("clearDialog"),
    confirmClearBtn: document.getElementById("confirmClearBtn")
  };

  const storedFavorites = loadStoredArray(STORAGE_KEYS.favorites)
    .filter((item) => {
      return (
        item &&
        typeof item.id === "string" &&
        typeof item.text === "string" &&
        Array.isArray(item.tags) &&
        sceneById.has(item.sceneId) &&
        styleById.has(item.styleId)
      );
    })
    .slice(0, MAX_FAVORITES);

  const storedHistory = loadStoredArray(STORAGE_KEYS.history)
    .filter((batch) => {
      return (
        batch &&
        typeof batch.id === "string" &&
        sceneById.has(batch.sceneId) &&
        styleById.has(batch.styleId) &&
        Array.isArray(batch.items) &&
        batch.items.length > 0
      );
    })
    .map((batch) =>
      Object.assign({}, batch, {
        items: batch.items
          .filter((item) => item && typeof item.text === "string" && Array.isArray(item.tags))
          .map((item) => ({ text: item.text, tags: item.tags }))
      })
    )
    .filter((batch) => batch.items.length > 0)
    .slice(0, MAX_HISTORY);

  const state = {
    sceneId: scenes[0].id,
    styleId: styles[0].id,
    detail: "",
    currentSet: null,
    activeTab: "create",
    favorites: storedFavorites,
    history: storedHistory,
    sessionTexts: new Set(),
    sessionUsedTemplates: new Set(),
    typing: null,
    refreshCount: 0,
    refreshResetTimer: 0,
    toastTimer: 0,
    scrollRaf: 0,
    scrollLockUntil: 0,
    scrollUnlockTimer: 0,
    pendingTypeTimer: 0,
    poster: {
      item: null,
      scene: null,
      style: null,
      layout: "center",
      photo: null,
      photoUrl: "",
      isOpen: false
    }
  };

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function loadStoredArray(key) {
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function persist(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      showToast("浏览器存储空间不足，先把旧记录清理一下吧");
    }
  }

  function saveFavorites() {
    state.favorites = state.favorites.slice(0, MAX_FAVORITES);
    persist(STORAGE_KEYS.favorites, state.favorites);
  }

  function saveHistory() {
    state.history = state.history.slice(0, MAX_HISTORY);
    persist(STORAGE_KEYS.history, state.history);
  }

  function randomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function shuffle(list) {
    const result = list.slice();
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = result[index];
      result[index] = result[swapIndex];
      result[swapIndex] = current;
    }
    return result;
  }

  function pad2(value) {
    const text = String(value);
    return text.length < 2 ? `0${text}` : text;
  }

  function getCurrentScene() {
    return sceneById.get(state.sceneId) || scenes[0];
  }

  function getCurrentStyle() {
    return styleById.get(state.styleId) || styles[0];
  }

  function formatDateCN(date) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function formatCardDate(date) {
    return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())} · ${WEEKDAYS[date.getDay()]}`;
  }

  function formatTimeLabel(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
      return "刚刚";
    }
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (sameDay) {
      return `今天 ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    }
    if (date.getFullYear() === now.getFullYear()) {
      return `${date.getMonth() + 1}.${date.getDate()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    }
    return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
  }

  function motionIsReduced() {
    const cssMotion = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--site-motion")
    );
    return reducedMotionQuery.matches || (Number.isFinite(cssMotion) && cssMotion <= 0.05);
  }

  function splitGraphemes(text) {
    if (graphemeSegmenter) {
      try {
        return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
      } catch (error) {
        graphemeSegmenter = null;
      }
    }
    return Array.from(text);
  }

  function replaceNodeChildren(node, children) {
    if (!node) {
      return;
    }
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
    if (!children) {
      return;
    }
    if (children.nodeType) {
      node.appendChild(children);
      return;
    }
    for (let index = 0; index < children.length; index += 1) {
      if (children[index]) {
        node.appendChild(children[index]);
      }
    }
  }

  function hasEmoji(text) {
    const characters = Array.from(String(text));
    return characters.some((character) => {
      const code = character.codePointAt(0);
      return (
        (code >= 0x1f000 && code <= 0x1faff) ||
        (code >= 0x2600 && code <= 0x27bf) ||
        (code >= 0x2b00 && code <= 0x2bff) ||
        (code >= 0xfe00 && code <= 0xfe0f) ||
        (code >= 0x1f1e6 && code <= 0x1f1ff)
      );
    });
  }

  function scrollNodeIntoView(node, block) {
    if (!node) {
      return;
    }
    const behavior = motionIsReduced() ? "auto" : "smooth";
    let fallbackUsed = false;

    const jumpToNode = () => {
      if (fallbackUsed) {
        return;
      }
      fallbackUsed = true;
      try {
        const top =
          node.getBoundingClientRect().top +
          (window.pageYOffset || document.documentElement.scrollTop || 0) -
          12;
        window.scrollTo(0, Math.max(0, top));
      } catch (error) {
        // Ignore scroll failures; the content is already visible in the DOM.
      }
    };

    try {
      node.scrollIntoView({ behavior, block: block || "start" });
    } catch (error) {
      try {
        node.scrollIntoView(true);
      } catch (innerError) {
        jumpToNode();
        return;
      }
    }

    window.setTimeout(() => {
      try {
        const rect = node.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
        if (rect.top < -2 || rect.top > viewportHeight * 0.6) {
          jumpToNode();
        }
      } catch (error) {
        // Keep the result content visible rather than failing the click.
      }
    }, 760);
  }

  function scrollWindowToTop() {
    const behavior = motionIsReduced() ? "auto" : "smooth";
    try {
      window.scrollTo({ top: 0, behavior });
    } catch (error) {
      window.scrollTo(0, 0);
    }
  }

  function parseDetailInput(raw) {
    const source = String(raw || "").trim();
    const info = {
      raw: source,
      place: "",
      food: "",
      weather: "",
      date: "",
      weekday: "",
      free: ""
    };
    if (!source) {
      return info;
    }

    const keyMap = {
      地点: "place",
      食物: "food",
      天气: "weather",
      日期: "date",
      星期: "weekday"
    };
    const freeParts = [];
    const segments = source.split(/[，,；;、\n]+/);
    segments.forEach((segment) => {
      const text = String(segment || "").trim();
      if (!text) {
        return;
      }
      const matched = text.match(/^(地点|食物|天气|日期|星期)\s*[=:：]\s*(.+)$/);
      if (matched) {
        info[keyMap[matched[1]]] = matched[2].trim().slice(0, 24);
      } else {
        freeParts.push(text);
      }
    });

    if (freeParts.length > 0 && !info.place && !info.food) {
      info.free = freeParts.join(" ").slice(0, 24);
    }
    return info;
  }

  function buildFallbackItems(scene, style, detail) {
    const sceneName = (scene && scene.name) || "日常";
    const sceneEmoji = (scene && scene.emoji) || "🌅";
    const styleEmoji = (style && style.emoji) || "✨";
    const info = parseDetailInput(detail);
    const anchor = info.place || info.food || info.free;
    let moment = "今天这一刻";
    if (anchor) {
      moment = `在${anchor}的这一刻`;
    } else if (info.weather) {
      moment = `${info.weather}的这一刻`;
    }
    const texts = [
      `${sceneEmoji} ${moment}，也很值得被好好记住。`,
      `${styleEmoji} 把普通的日子过成喜欢的样子，就已经很厉害啦。`,
      `生活不必时时高光，认真感受的每个${sceneName}瞬间都算数。`
    ];
    return texts.map((text) => ({
      id: makeId(),
      text,
      tags: FALLBACK_TAGS.slice(),
      animated: false
    }));
  }

  function applyTheme(node, theme) {
    THEME_KEYS.forEach((key) => {
      node.style.setProperty(`--theme-${key}`, theme[key]);
    });
  }

  function makeChip(label, className) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = label;
    return span;
  }

  function renderSceneOptions() {
    const fragment = document.createDocumentFragment();
    scenes.forEach((scene) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "scene-pill";
      button.dataset.scene = scene.id;

      const emoji = document.createElement("span");
      emoji.className = "scene-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = scene.emoji;

      const label = document.createElement("span");
      label.textContent = scene.name;

      button.append(emoji, label);
      button.setAttribute("aria-label", `场景：${scene.name}`);
      fragment.appendChild(button);
    });
    replaceNodeChildren(el.sceneScroller, fragment);
    syncSelectionUI(false);
  }

  function renderStyleOptions() {
    const fragment = document.createDocumentFragment();
    styles.forEach((style) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "style-card";
      button.dataset.style = style.id;
      applyTheme(button, style.theme);

      const head = document.createElement("span");
      head.className = "style-name";

      const emoji = document.createElement("span");
      emoji.className = "style-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = style.emoji;

      const name = document.createElement("strong");
      name.textContent = style.name;
      head.append(emoji, name);

      const vibe = document.createElement("small");
      vibe.className = "style-vibe";
      vibe.textContent = style.vibe;

      const check = document.createElement("span");
      check.className = "style-check";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";

      button.append(head, vibe, check);
      button.setAttribute("aria-label", `风格：${style.name}，${style.vibe}`);
      fragment.appendChild(button);
    });
    replaceNodeChildren(el.styleGrid, fragment);
    syncSelectionUI(false);
  }

  function renderLayoutOptions() {
    const fragment = document.createDocumentFragment();
    layoutPresets.forEach((layout) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "layout-btn";
      button.dataset.layout = layout.id;

      const name = document.createElement("strong");
      name.textContent = layout.name;
      const hint = document.createElement("small");
      hint.textContent = layout.hint;

      button.append(name, hint);
      fragment.appendChild(button);
    });
    replaceNodeChildren(el.layoutSwitcher, fragment);
    syncLayoutButtons();
  }

  function syncSelectionUI(scrollScene) {
    el.sceneScroller.querySelectorAll("[data-scene]").forEach((button) => {
      const selected = button.dataset.scene === state.sceneId;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    el.styleGrid.querySelectorAll("[data-style]").forEach((button) => {
      const selected = button.dataset.style === state.styleId;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    if (scrollScene) {
      const activeScene = el.sceneScroller.querySelector(`[data-scene="${state.sceneId}"]`);
      if (activeScene) {
        try {
          activeScene.scrollIntoView({
            behavior: motionIsReduced() ? "auto" : "smooth",
            block: "nearest",
            inline: "center"
          });
        } catch (error) {
          activeScene.scrollIntoView(false);
        }
      }
    }
  }

  function syncLayoutButtons() {
    el.layoutSwitcher.querySelectorAll("[data-layout]").forEach((button) => {
      const selected = button.dataset.layout === state.poster.layout;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function selectScene(sceneId) {
    if (!sceneById.has(sceneId) || sceneId === state.sceneId) {
      return;
    }
    state.sceneId = sceneId;
    syncSelectionUI(true);
  }

  function selectStyle(styleId) {
    if (!styleById.has(styleId) || styleId === state.styleId) {
      return;
    }
    state.styleId = styleId;
    syncSelectionUI(false);
  }

  function updateDetailUi() {
    const value = el.detailInput.value;
    state.detail = value;
    el.detailCount.textContent = `${value.length}/36`;
  }

  function pickTagSet(scene, style) {
    const sceneTags = shuffle(scene.tags).slice(0, 2);
    return Array.from(new Set([style.tag].concat(sceneTags))).slice(0, 3);
  }

  function fillTemplate(rawText, scene, style, detail) {
    const now = new Date();
    const info = parseDetailInput(detail);
    const hasDetail = info.raw !== "";
    const hasPlaceholder = rawText.includes("{地点}");
    const hasFoodPlaceholder = rawText.includes("{食物}");
    let detailTarget = "";

    if (hasDetail && !info.place && !info.food) {
      if (scene.id === "food" && hasFoodPlaceholder) {
        detailTarget = "食物";
      } else if (hasPlaceholder) {
        detailTarget = "地点";
      } else if (hasFoodPlaceholder) {
        detailTarget = "食物";
      }
    }

    const placeBank = scene.places && scene.places.length ? scene.places : defaults.places;
    const foodBank = scene.foods && scene.foods.length ? scene.foods : defaults.foods;
    const weatherBank = defaults.weathers;

    const values = {
      地点: info.place || (detailTarget === "地点" ? info.free : randomItem(placeBank)),
      食物: info.food || (detailTarget === "食物" ? info.free : randomItem(foodBank)),
      日期: info.date || formatDateCN(now),
      星期: info.weekday || WEEKDAYS[now.getDay()],
      天气: info.weather || randomItem(weatherBank)
    };

    let text = rawText.replace(/\{(地点|食物|日期|星期|天气)\}/g, (match, key) => values[key] || match);

    if (!hasEmoji(text)) {
      text += ` ${randomItem([scene.emoji, style.emoji, "✨"])}`;
    }

    return text;
  }

  function ensureSessionUnique(text, scene, style) {
    if (!state.sessionTexts.has(text)) {
      return text;
    }
    const extras = shuffle(
      Array.from(new Set([scene.emoji, style.emoji, "✨", "🫧", "🌿", "💫", "🪄", "💌"]))
    );
    for (const extra of extras) {
      const variant = `${text} ${extra}`;
      if (!state.sessionTexts.has(variant)) {
        return variant;
      }
    }
    return `${text} ${extras[0]}`;
  }

  function buildCandidates(scene, style, detail, count) {
    const sceneTemplates = templates[scene.id];
    const rawPool = sceneTemplates && sceneTemplates[style.id];
    if (!Array.isArray(rawPool) || rawPool.length === 0) {
      return [];
    }

    const entries = rawPool.map((raw, index) => ({
      raw,
      index,
      key: `${scene.id}.${style.id}.${index}`,
      usesDetailVariable: /\{(地点|食物|天气|日期|星期)\}/.test(raw)
    }));

    const unused = entries.filter((entry) => !state.sessionUsedTemplates.has(entry.key));
    const used = entries.filter((entry) => state.sessionUsedTemplates.has(entry.key));
    const preferred = shuffle(unused.filter((entry) => detail && entry.usesDetailVariable));
    const otherUnused = shuffle(unused.filter((entry) => !detail || !entry.usesDetailVariable));
    const ordered = preferred.concat(otherUnused, shuffle(used));

    const items = [];
    for (const entry of ordered) {
      if (items.length >= count) {
        break;
      }

      let text = fillTemplate(entry.raw, scene, style, detail);
      text = ensureSessionUnique(text, scene, style);

      if (items.some((item) => item.text === text)) {
        continue;
      }

      state.sessionTexts.add(text);
      state.sessionUsedTemplates.add(entry.key);

      items.push({
        id: makeId(),
        text,
        tags: pickTagSet(scene, style),
        animated: false
      });
    }

    return items;
  }

  function announce(message) {
    el.srLive.textContent = "";
    window.setTimeout(() => {
      el.srLive.textContent = message;
    }, 30);
  }

  function handleGenerate() {
    try {
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
    } catch (error) {
      // Ignore focus cleanup failures.
    }

    const scene = getCurrentScene();
    const style = getCurrentStyle();
    let detail = "";
    try {
      detail = el.detailInput.value.trim();
    } catch (error) {
      detail = "";
    }

    let items = [];
    try {
      const generated = buildCandidates(scene, style, detail, 3);
      if (Array.isArray(generated) && generated.length > 0) {
        items = generated;
      }
    } catch (error) {
      console.error("生成文案时出现异常，已启用兜底内容", error);
    }

    if (!Array.isArray(items) || items.length === 0) {
      items = buildFallbackItems(scene, style, detail);
    } else if (items.length < 3) {
      const fallback = buildFallbackItems(scene, style, detail);
      while (items.length < 3) {
        items.push(fallback[items.length % fallback.length]);
      }
    }

    try {
      resetRefreshCounter();
      stopTyping(false);
    } catch (error) {
      // The generation flow below does not depend on these cosmetic resets.
    }

    const batch = {
      id: makeId(),
      sceneId: scene.id,
      styleId: style.id,
      detail,
      createdAt: Date.now(),
      items: items.map((item) => ({ text: item.text, tags: item.tags }))
    };

    state.currentSet = {
      id: batch.id,
      sceneId: scene.id,
      styleId: style.id,
      detail,
      items,
      activeIndex: 0
    };

    try {
      state.history.unshift(batch);
      saveHistory();
      updateCounts();
    } catch (error) {
      console.error("保存生成记录失败，文案仍会正常显示", error);
    }

    try {
      renderResults({ scrollIntoView: true, animate: true });
    } catch (error) {
      console.error("渲染结果卡片失败，已启用简化展示", error);
      renderEmergencyResults(items, scene, style);
    }

    showToast("已生成 3 条文案 ✨");
    announce(`已生成三条${scene.name}风格的${style.name}文案`);
  }

  function renderEmergencyResults(items, scene, style) {
    try {
      el.resultMeta.textContent = `${scene.name} × ${style.name}`;
      el.resultSection.hidden = false;
      const fragment = document.createDocumentFragment();
      items.slice(0, 3).forEach((item, index) => {
        const card = document.createElement("article");
        card.className = "result-card is-current is-ready";
        card.dataset.index = String(index);
        card.setAttribute("role", "listitem");
        const text = document.createElement("p");
        text.className = "card-text";
        text.textContent = item.text;
        card.appendChild(text);
        fragment.appendChild(card);
      });
      replaceNodeChildren(el.resultTrack, fragment);
      replaceNodeChildren(el.resultDots, []);
      const total = Math.min(3, items.length);
      el.slideCount.textContent = `01 / ${pad2(total)}`;
      if (el.prevBtn) {
        el.prevBtn.disabled = true;
      }
      if (el.nextBtn) {
        el.nextBtn.disabled = true;
      }
      scrollNodeIntoView(el.resultSection, "start");
    } catch (error) {
      console.error("兜底展示失败", error);
    }
  }

  function renderResults(options = {}) {
    const { scrollIntoView = false } = options;
    const currentSet = state.currentSet;
    if (!currentSet) {
      el.resultSection.hidden = true;
      return;
    }

    const scene = sceneById.get(currentSet.sceneId) || scenes[0];
    const style = styleById.get(currentSet.styleId) || styles[0];
    const theme = style.theme;

    THEME_KEYS.forEach((key) => {
      el.resultSection.style.setProperty(`--theme-${key}`, theme[key]);
    });

    el.resultMeta.textContent = `${scene.name} × ${style.name}`;
    el.resultSection.hidden = false;

    const fragment = document.createDocumentFragment();
    currentSet.items.forEach((item, index) => {
      const card = document.createElement("article");
      card.className = "result-card is-ready";
      card.dataset.index = String(index);
      card.setAttribute("role", "listitem");
      card.setAttribute("aria-label", `备选 ${index + 1}：${item.text}`);
      applyTheme(card, theme);

      const top = document.createElement("div");
      top.className = "card-top";

      const chips = document.createElement("div");
      chips.className = "card-chips";
      chips.append(
        makeChip(`${scene.emoji} ${scene.name}`, "card-chip"),
        makeChip(`${style.emoji} ${style.name}`, "card-chip")
      );

      const number = document.createElement("span");
      number.className = "card-note";
      number.textContent = `NOTE ${pad2(index + 1)}`;
      top.append(chips, number);

      const text = document.createElement("p");
      text.className = "card-text";
      text.textContent = item.text;

      const tags = document.createElement("div");
      tags.className = "card-tags";
      item.tags.forEach((tag) => {
        const tagNode = document.createElement("span");
        tagNode.className = "card-tag";
        tagNode.textContent = tag;
        tags.appendChild(tagNode);
      });

      const emoji = document.createElement("span");
      emoji.className = "card-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = scene.emoji;

      card.append(top, text, tags, emoji);
      fragment.appendChild(card);
    });

    replaceNodeChildren(el.resultTrack, fragment);
    renderDots(currentSet.items.length);
    syncActiveCard(currentSet.activeIndex, { scroll: false, animate: false });

    if (scrollIntoView) {
      scrollNodeIntoView(el.resultSection, "start");
      state.pendingTypeTimer = window.setTimeout(() => {
        state.pendingTypeTimer = 0;
        if (!state.currentSet || state.currentSet.activeIndex !== 0) {
          return;
        }
        const activeItem = state.currentSet.items[0];
        if (activeItem && !activeItem.animated) {
          typeActiveCard();
        }
      }, motionIsReduced() ? 0 : 320);

      window.setTimeout(() => {
        if (state.currentSet && state.currentSet.activeIndex === 0) {
          ensureCardComplete(0);
        }
      }, 3200);
    } else {
      typeActiveCard();
    }

    const placeFirstCard = () => {
      scrollToCard(0, "auto");
      if (scrollIntoView) {
        scrollNodeIntoView(el.resultSection, "start");
      }
    };

    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(placeFirstCard);
    } else {
      window.setTimeout(placeFirstCard, 16);
    }
  }

  function renderDots(count) {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < count; index += 1) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "dot";
      dot.dataset.index = String(index);
      dot.setAttribute("aria-label", `查看第 ${index + 1} 条文案`);
      fragment.appendChild(dot);
    }
    replaceNodeChildren(el.resultDots, fragment);
    updateDots();
  }

  function updateDots() {
    if (!state.currentSet) {
      return;
    }
    const total = state.currentSet.items.length;
    const active = state.currentSet.activeIndex;
    el.resultDots.querySelectorAll(".dot").forEach((dot, index) => {
      const isActive = index === active;
      dot.classList.toggle("is-active", isActive);
      dot.setAttribute("aria-pressed", String(isActive));
    });
    el.slideCount.textContent = `${pad2(active + 1)} / ${pad2(total)}`;
    if (el.prevBtn) {
      el.prevBtn.disabled = active <= 0;
    }
    if (el.nextBtn) {
      el.nextBtn.disabled = active >= total - 1;
    }
  }

  function syncActiveCard(index, options = {}) {
    const { scroll = false, animate = true } = options;
    if (!state.currentSet) {
      return;
    }
    const boundedIndex = Math.max(0, Math.min(index, state.currentSet.items.length - 1));
    window.clearTimeout(state.pendingTypeTimer);
    state.pendingTypeTimer = 0;
    state.currentSet.activeIndex = boundedIndex;

    el.resultTrack.querySelectorAll(".result-card").forEach((card, cardIndex) => {
      card.classList.toggle("is-current", cardIndex === boundedIndex);
    });
    updateDots();
    updateFavoriteButton();

    if (scroll) {
      state.scrollLockUntil = performance.now() + 700;
      window.clearTimeout(state.scrollUnlockTimer);
      state.scrollUnlockTimer = window.setTimeout(() => {
        state.scrollUnlockTimer = 0;
        handleTrackScroll();
      }, 740);
      scrollToCard(boundedIndex, motionIsReduced() ? "auto" : "smooth");
    }

    const item = state.currentSet.items[boundedIndex];
    if (animate && item && !item.animated && el.resultSection.hidden === false) {
      typeActiveCard();
    } else if (item && item.animated) {
      ensureCardComplete(boundedIndex);
    }
  }

  function scrollToCard(index, behavior) {
    const card = el.resultTrack.querySelector(`.result-card[data-index="${index}"]`);
    if (!card) {
      return;
    }
    const trackRect = el.resultTrack.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const target =
      el.resultTrack.scrollLeft +
      (cardRect.left - trackRect.left) -
      (el.resultTrack.clientWidth - cardRect.width) / 2;
    const targetLeft = Math.max(0, target);

    if (behavior === "auto" || typeof el.resultTrack.scrollTo !== "function") {
      el.resultTrack.scrollLeft = targetLeft;
      return;
    }

    try {
      el.resultTrack.scrollTo({ left: targetLeft, behavior });
    } catch (error) {
      el.resultTrack.scrollLeft = targetLeft;
    }
  }

  function typeActiveCard() {
    if (!state.currentSet) {
      return;
    }
    const index = state.currentSet.activeIndex;
    const item = state.currentSet.items[index];
    const card = el.resultTrack.querySelector(`.result-card[data-index="${index}"]`);
    if (!item || !card) {
      return;
    }

    const textEl = card.querySelector(".card-text");
    const fullText = item.text;

    try {
      stopTyping(true);
      item.animated = false;

      card.classList.remove("is-ready");
      textEl.classList.remove("typing-cursor");
      textEl.textContent = fullText;

      if (motionIsReduced()) {
        card.classList.add("is-ready");
        item.animated = true;
        return;
      }

      textEl.textContent = "";
      textEl.classList.add("typing-cursor");
      const graphemes = splitGraphemes(fullText);
      const token = {
        index,
        item,
        card,
        textEl,
        fullText,
        cursor: 0,
        timer: 0
      };
      state.typing = token;
      const baseDelay = Math.max(14, Math.min(31, Math.round(1250 / Math.max(1, graphemes.length))));

      const tick = () => {
        try {
          if (state.typing !== token) {
            return;
          }
          if (token.cursor >= graphemes.length) {
            state.typing = null;
            completeTyping(token);
            return;
          }
          const char = graphemes[token.cursor];
          token.textEl.textContent += char;
          token.cursor += 1;

          let delay = baseDelay;
          if ("，、；".includes(char)) {
            delay += 46;
          } else if ("。！？".includes(char)) {
            delay += 92;
          }
          token.timer = window.setTimeout(tick, delay);
        } catch (error) {
          state.typing = null;
          completeTyping(token);
        }
      };

      tick();
    } catch (error) {
      console.error("打字机效果异常，已直接展示完整文案", error);
      state.typing = null;
      item.animated = true;
      if (textEl) {
        textEl.textContent = fullText;
        textEl.classList.remove("typing-cursor");
      }
      card.classList.add("is-ready");
    }
  }

  function completeTyping(token) {
    try {
      if (!token.textEl || !token.textEl.isConnected) {
        return;
      }
      token.textEl.textContent = token.fullText;
      token.textEl.classList.remove("typing-cursor");
      token.card.classList.add("is-ready");
      token.item.animated = true;
    } catch (error) {
      if (token.item) {
        token.item.animated = true;
      }
    }
  }

  function stopTyping(completeCurrent) {
    const token = state.typing;
    if (!token) {
      return;
    }
    window.clearTimeout(token.timer);
    state.typing = null;
    if (completeCurrent) {
      completeTyping(token);
    }
  }

  function ensureCardComplete(index) {
    const card = el.resultTrack.querySelector(`.result-card[data-index="${index}"]`);
    const item = state.currentSet && state.currentSet.items[index];
    if (!card || !item) {
      return;
    }
    const textEl = card.querySelector(".card-text");
    if (textEl && textEl.textContent !== item.text) {
      textEl.textContent = item.text;
    }
    if (textEl) {
      textEl.classList.remove("typing-cursor");
    }
    card.classList.add("is-ready");
    item.animated = true;
  }

  function getActiveItem() {
    if (!state.currentSet) {
      return null;
    }
    return state.currentSet.items[state.currentSet.activeIndex] || null;
  }

  function getActiveSceneAndStyle() {
    if (!state.currentSet) {
      return { scene: getCurrentScene(), style: getCurrentStyle() };
    }
    return {
      scene: sceneById.get(state.currentSet.sceneId) || scenes[0],
      style: styleById.get(state.currentSet.styleId) || styles[0]
    };
  }

  function favoriteSignature(item) {
    return `${item.sceneId}::${item.text}::${item.tags.join("|")}`;
  }

  function isItemFavorited(item) {
    if (!item) {
      return false;
    }
    const signature = `${state.currentSet ? state.currentSet.sceneId : ""}::${item.text}::${item.tags.join("|")}`;
    return state.favorites.some(
      (favorite) =>
        favoriteSignature({
          sceneId: favorite.sceneId,
          text: favorite.text,
          tags: favorite.tags
        }) === signature
    );
  }

  function updateFavoriteButton() {
    const item = getActiveItem();
    const favorited = isItemFavorited(item);
    el.favBtn.setAttribute("aria-pressed", String(favorited));
    el.favIcon.textContent = favorited ? "❤️" : "🤍";
    el.favLabel.textContent = favorited ? "已收藏" : "收藏";
  }

  function toggleFavorite() {
    const item = getActiveItem();
    if (!item || !state.currentSet) {
      return;
    }
    const { scene, style } = getActiveSceneAndStyle();
    const existingIndex = state.favorites.findIndex((favorite) => {
      return (
        favorite.sceneId === state.currentSet.sceneId &&
        favorite.text === item.text &&
        favorite.tags.join("|") === item.tags.join("|")
      );
    });

    if (existingIndex >= 0) {
      state.favorites.splice(existingIndex, 1);
      saveFavorites();
      showToast("已取消收藏");
    } else {
      state.favorites.unshift({
        id: makeId(),
        sceneId: scene.id,
        styleId: style.id,
        text: item.text,
        tags: item.tags.slice(),
        savedAt: Date.now()
      });
      saveFavorites();
      showToast("已加入收藏夹 ❤️");
    }

    updateFavoriteButton();
    updateCounts();
    renderFavorites();
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // Fall through to the legacy path when clipboard permission is denied.
      }
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-200vh";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    return copied;
  }

  async function copyActiveCopy() {
    const item = getActiveItem();
    if (!item) {
      return;
    }
    const payload = `${item.text}\n\n${item.tags.join(" ")}`;
    const copied = await copyToClipboard(payload);
    showToast(copied ? "已复制，去发圈吧～" : "复制失败了，长按文案试试");
    if (copied) {
      announce("文案和话题标签已复制");
    }
  }

  function handleRefresh() {
    if (!state.currentSet) {
      return;
    }
    const { scene, style } = getActiveSceneAndStyle();
    const newCandidates = buildCandidates(scene, style, state.currentSet.detail, 1);
    const newItem = newCandidates[0];
    if (!newItem) {
      showToast("暂时换不出新的啦，要不要改个细节？");
      return;
    }

    stopTyping(false);
    window.clearTimeout(state.pendingTypeTimer);
    state.pendingTypeTimer = 0;
    const index = state.currentSet.activeIndex;
    state.currentSet.items[index] = newItem;
    syncHistoryWithCurrentSet();
    updateCardAfterRefresh(index);
    registerRefreshClick();
  }

  function updateCardAfterRefresh(index) {
    const item = state.currentSet && state.currentSet.items[index];
    const card = el.resultTrack.querySelector(`.result-card[data-index="${index}"]`);
    if (!item || !card) {
      return;
    }

    const textEl = card.querySelector(".card-text");
    const tagsEl = card.querySelector(".card-tags");
    textEl.textContent = item.text;
    replaceNodeChildren(
      tagsEl,
      item.tags.map((tag) => {
        const tagNode = document.createElement("span");
        tagNode.className = "card-tag";
        tagNode.textContent = tag;
        return tagNode;
      })
    );
    card.classList.remove("is-ready");
    card.setAttribute("aria-label", `备选 ${index + 1}：${item.text}`);
    updateFavoriteButton();
    typeActiveCard();
    announce(`已换一条：${item.text}`);
  }

  function syncHistoryWithCurrentSet() {
    if (!state.currentSet) {
      return;
    }
    const batch = state.history.find((entry) => entry.id === state.currentSet.id);
    if (!batch) {
      return;
    }
    batch.items = state.currentSet.items.map((item) => ({ text: item.text, tags: item.tags.slice() }));
    batch.detail = state.currentSet.detail;
    saveHistory();
  }

  function registerRefreshClick() {
    state.refreshCount += 1;
    window.clearTimeout(state.refreshResetTimer);
    state.refreshResetTimer = window.setTimeout(() => {
      state.refreshCount = 0;
    }, 12000);

    if (state.refreshCount >= 10) {
      state.refreshCount = 0;
      openDialog(el.eggDialog);
    }
  }

  function resetRefreshCounter() {
    state.refreshCount = 0;
    window.clearTimeout(state.refreshResetTimer);
    state.refreshResetTimer = 0;
  }

  function showToast(message) {
    window.clearTimeout(state.toastTimer);
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
    }, 2300);
  }

  function updateCounts() {
    const favoriteCount = state.favorites.length;
    const historyCount = state.history.length;

    el.favoritesCount.textContent = `${favoriteCount} 条`;
    el.favTabCount.hidden = favoriteCount === 0;
    el.favTabCount.textContent = favoriteCount > 99 ? "99+" : String(favoriteCount);
    el.historyTabCount.hidden = historyCount === 0;
    el.historyTabCount.textContent = historyCount > 99 ? "99+" : String(historyCount);
    el.clearHistoryBtn.disabled = historyCount === 0;
  }

  function buildCollectionCard(item, type) {
    const scene = sceneById.get(item.sceneId) || scenes[0];
    const style = styleById.get(item.styleId) || styles[0];
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const timestamp = type === "favorite" ? item.savedAt : item.createdAt;
    const displayText = type === "favorite" ? item.text : item.items[0].text;
    const displayTags = type === "favorite" ? tags : item.items[0].tags;

    const card = document.createElement("article");
    card.className = "saved-card";
    card.dataset.id = item.id;
    applyTheme(card, style.theme);

    const top = document.createElement("div");
    top.className = "saved-top";
    const chips = document.createElement("div");
    chips.className = "saved-chips";
    chips.append(
      makeChip(`${scene.emoji} ${scene.name}`, "mini-chip"),
      makeChip(`${style.emoji} ${style.name}`, "mini-chip")
    );

    const time = document.createElement("time");
    time.className = "saved-time";
    time.textContent = formatTimeLabel(timestamp);
    if (Number.isFinite(new Date(timestamp).getTime())) {
      time.setAttribute("datetime", new Date(timestamp).toISOString());
    }
    top.append(chips, time);

    const text = document.createElement("p");
    text.className = "saved-text single-line";
    text.textContent = displayText;

    const tagRow = document.createElement("div");
    tagRow.className = "saved-tags";
    displayTags.forEach((tag) => {
      const tagNode = document.createElement("span");
      tagNode.textContent = tag;
      tagRow.appendChild(tagNode);
    });

    const footer = document.createElement("div");
    footer.className = "saved-foot";
    const info = document.createElement("span");
    info.className = "saved-info";
    info.textContent = type === "favorite" ? "文案 + 话题已存好" : `共 ${item.items.length} 条备选`;

    const actions = document.createElement("div");
    actions.className = "saved-actions";
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "mini-btn";
    copyButton.dataset.action = "copy";
    copyButton.textContent = "复制";

    if (type === "favorite") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "mini-btn solid";
      removeButton.dataset.action = "remove";
      removeButton.textContent = "移除";
      actions.append(copyButton, removeButton);
    } else {
      const restoreButton = document.createElement("button");
      restoreButton.type = "button";
      restoreButton.className = "mini-btn solid";
      restoreButton.dataset.action = "restore";
      restoreButton.textContent = "回看";
      actions.append(copyButton, restoreButton);
    }

    footer.append(info, actions);

    const sticker = document.createElement("span");
    sticker.className = "emoji-sticker";
    sticker.setAttribute("aria-hidden", "true");
    sticker.textContent = scene.emoji;

    card.append(top, text, tagRow, footer, sticker);
    return card;
  }

  function renderFavorites() {
    const fragment = document.createDocumentFragment();
    state.favorites.forEach((favorite) => {
      fragment.appendChild(buildCollectionCard(favorite, "favorite"));
    });
    replaceNodeChildren(el.favoritesList, fragment);
    el.favoritesEmpty.hidden = state.favorites.length > 0;
    el.favoritesList.hidden = state.favorites.length === 0;
    el.favoritesCount.textContent = `${state.favorites.length} 条`;
  }

  function renderHistory() {
    const fragment = document.createDocumentFragment();
    state.history.forEach((batch) => {
      fragment.appendChild(buildCollectionCard(batch, "history"));
    });
    replaceNodeChildren(el.historyList, fragment);
    el.historyEmpty.hidden = state.history.length > 0;
    el.historyList.hidden = state.history.length === 0;
    updateCounts();
  }

  function findFavoriteById(id) {
    return state.favorites.find((favorite) => favorite.id === id) || null;
  }

  function findHistoryById(id) {
    return state.history.find((batch) => batch.id === id) || null;
  }

  async function copyFavoriteItem(favorite) {
    const copied = await copyToClipboard(`${favorite.text}\n\n${favorite.tags.join(" ")}`);
    showToast(copied ? "已复制，去发圈吧～" : "复制失败了，长按文案试试");
  }

  function removeFavoriteById(id) {
    const index = state.favorites.findIndex((favorite) => favorite.id === id);
    if (index < 0) {
      return;
    }
    state.favorites.splice(index, 1);
    saveFavorites();
    updateCounts();
    renderFavorites();
    updateFavoriteButton();
    showToast("已取消收藏");
  }

  function restoreHistoryBatch(id) {
    const batch = findHistoryById(id);
    if (!batch) {
      return;
    }

    const scene = sceneById.get(batch.sceneId) || scenes[0];
    const style = styleById.get(batch.styleId) || styles[0];
    stopTyping(false);
    resetRefreshCounter();

    state.sceneId = scene.id;
    state.styleId = style.id;
    el.detailInput.placeholder = scene.hint;
    el.detailInput.value = batch.detail || "";
    state.detail = batch.detail || "";
    updateDetailUi();
    syncSelectionUI(false);

    state.currentSet = {
      id: batch.id,
      sceneId: batch.sceneId,
      styleId: batch.styleId,
      detail: batch.detail || "",
      activeIndex: 0,
      items: batch.items.map((item) => ({
        id: makeId(),
        text: item.text,
        tags: item.tags.slice(),
        animated: false
      }))
    };

    switchTab("create", { scroll: false });
    renderResults({ scrollIntoView: true });
    showToast("把这句话搬回结果区啦");
  }

  async function copyHistoryBatch(batch) {
    const first = batch.items[0];
    if (!first) {
      return;
    }
    const copied = await copyToClipboard(`${first.text}\n\n${first.tags.join(" ")}`);
    showToast(copied ? "已复制，去发圈吧～" : "复制失败了，长按文案试试");
  }

  function switchTab(tabName, options = {}) {
    const { scroll = true } = options;
    if (!["create", "favorites", "history"].includes(tabName)) {
      return;
    }
    state.activeTab = tabName;
    stopTyping(true);

    const viewMap = {
      create: document.getElementById("view-create"),
      favorites: el.favoritesView,
      history: el.historyView
    };

    Object.entries(viewMap).forEach(([name, view]) => {
      const active = name === tabName;
      view.hidden = !active;
      view.classList.toggle("is-active", active);
    });

    el.tabbar.querySelectorAll("[data-tab]").forEach((button) => {
      const active = button.dataset.tab === tabName;
      button.classList.toggle("is-active", active);
      if (active) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    if (tabName === "favorites") {
      renderFavorites();
    } else if (tabName === "history") {
      renderHistory();
    } else {
      updateFavoriteButton();
    }

    if (scroll) {
      scrollWindowToTop();
    }
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) {
      return;
    }
    if (typeof dialog.showModal === "function") {
      try {
        dialog.showModal();
        return;
      } catch (error) {
        // Fall back to a plain open dialog below.
      }
    }
    dialog.setAttribute("open", "");
    dialog.classList.add("is-fallback-open");
  }

  function closeDialog(dialog) {
    if (!dialog) {
      return;
    }
    if (typeof dialog.close === "function" && dialog.open) {
      try {
        dialog.close();
        return;
      } catch (error) {
        // Fall through to attribute cleanup.
      }
    }
    dialog.removeAttribute("open");
    dialog.classList.remove("is-fallback-open");
  }

  function openPosterDialog() {
    const item = getActiveItem();
    if (!item || !state.currentSet) {
      return;
    }
    const { scene, style } = getActiveSceneAndStyle();
    stopTyping(true);

    state.poster.item = item;
    state.poster.scene = scene;
    state.poster.style = style;
    state.poster.layout = "center";
    cleanPosterPhoto();
    syncLayoutButtons();
    el.removePhotoBtn.hidden = true;
    el.photoInput.value = "";
    restorePosterHint();
    el.posterCanvas.setAttribute("aria-label", `配图卡片预览：${item.text}`);

    openDialog(el.posterDialog);
    state.poster.isOpen = true;
    renderPoster();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready
        .then(() => {
          if (state.poster.isOpen) {
            renderPoster();
          }
        })
        .catch(() => {});
    }
  }

  function cleanPosterPhoto() {
    if (state.poster.photoUrl) {
      URL.revokeObjectURL(state.poster.photoUrl);
      state.poster.photoUrl = "";
    }
    state.poster.photo = null;
  }

  function removePosterPhoto() {
    cleanPosterPhoto();
    el.photoInput.value = "";
    el.removePhotoBtn.hidden = true;
    restorePosterHint();
    renderPoster();
  }

  function restorePosterHint() {
    el.posterHint.textContent = "照片会被铺成半透明背景 · 右下角有水印「朋友圈嘴替」";
  }

  function handlePhotoUpload(file) {
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      el.posterHint.textContent = "请选择一张图片文件哦";
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      cleanPosterPhoto();
      state.poster.photo = image;
      state.poster.photoUrl = url;
      el.removePhotoBtn.hidden = false;
      el.posterHint.textContent = "照片已铺成半透明背景 · 右下角有水印「朋友圈嘴替」";
      renderPoster();
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      el.posterHint.textContent = "这张照片读取失败，换一张试试吧";
    };
    image.src = url;
  }

  function handleDownloadPoster() {
    renderPoster();
    const originalContent = el.downloadBtn.innerHTML;
    const today = new Date();
    const fileName = `朋友圈嘴替-${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}.png`;

    const finish = (succeeded) => {
      el.downloadBtn.innerHTML = succeeded ? "<span>✓</span> 已保存到本地" : "<span>!</span> 下载没成功，再试一次";
      el.downloadBtn.disabled = true;
      window.setTimeout(() => {
        el.downloadBtn.innerHTML = originalContent;
        el.downloadBtn.disabled = false;
      }, 1900);
      if (succeeded) {
        announce("配图卡片已保存为图片");
      }
    };

    if (!el.posterCanvas.toBlob) {
      try {
        const link = document.createElement("a");
        link.href = el.posterCanvas.toDataURL("image/png");
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        finish(true);
      } catch (error) {
        finish(false);
      }
      return;
    }

    el.posterCanvas.toBlob((blob) => {
      if (!blob) {
        finish(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1600);
      finish(true);
    }, "image/png");
  }

  function drawPosterCard() {
    const { item, scene, style, layout, photo } = state.poster;
    if (!item || !scene || !style) {
      return;
    }
    drawCard({
      canvas: el.posterCanvas,
      text: item.text,
      scene,
      style,
      layout,
      photo,
      date: new Date()
    });
  }

  function drawCard({ canvas, text, scene, style, layout, photo, date }) {
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const width = canvas.width;
    const height = canvas.height;
    const theme = style.theme;
    context.clearRect(0, 0, width, height);
    context.save();

    if (layout === "polaroid") {
      drawPolaroidCard(context, width, height, {
        text,
        scene,
        style,
        photo,
        date,
        theme
      });
    } else {
      drawFullBleedCard(context, width, height, {
        text,
        scene,
        style,
        photo,
        date,
        theme,
        layout
      });
    }

    context.restore();
  }

  function drawFullBleedCard(context, width, height, options) {
    const { text, scene, style, photo, date, theme, layout } = options;
    const textColor = photo ? "#fffdf9" : theme.text;

    if (photo) {
      drawCoverImage(context, photo, 0, 0, width, height);
      context.fillStyle = "rgba(18, 13, 17, 0.46)";
      context.fillRect(0, 0, width, height);
      const vignette = context.createLinearGradient(0, 0, 0, height);
      vignette.addColorStop(0, "rgba(15, 11, 14, 0.12)");
      vignette.addColorStop(0.6, "rgba(15, 11, 14, 0.18)");
      vignette.addColorStop(1, "rgba(15, 11, 14, 0.48)");
      context.fillStyle = vignette;
      context.fillRect(0, 0, width, height);
    } else {
      const background = context.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, theme.gradient[0]);
      background.addColorStop(0.55, theme.bg);
      background.addColorStop(1, theme.gradient[1]);
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
      drawBackgroundGlow(context, width, height, theme);
      drawPaperGrain(context, width, height, theme, false);
    }

    drawInsetFrame(context, width, height, textColor, photo);
    drawSceneDecor(context, width, height, scene, photo ? "#fffdf9" : theme.text, layout);

    context.textBaseline = "top";
    context.fillStyle = textColor;
    context.globalAlpha = photo ? 0.86 : 0.68;
    context.font = `500 27px ${FONT_SANS}`;
    context.textAlign = layout === "magazine" ? "left" : "center";
    const dateX = layout === "magazine" ? 112 : width / 2;
    context.fillText(formatCardDate(date), dateX, 101);
    context.globalAlpha = 1;

    if (layout === "magazine") {
      drawMagazineLayout(context, width, height, {
        text,
        scene,
        photo,
        theme,
        textColor
      });
    } else {
      drawCenteredLayout(context, width, height, {
        text,
        scene,
        photo,
        theme,
        textColor
      });
    }

    drawWatermark(context, width, height, textColor, photo);
  }

  function drawCenteredLayout(context, width, height, options) {
    const { text, scene, photo, theme, textColor } = options;
    const fitted = fitTextBlock(context, text, {
      maxWidth: 852,
      maxHeight: 646,
      maxFont: 88,
      minFont: 38,
      lineHeightRatio: 1.46,
      weight: 650,
      family: FONT_SANS
    });

    context.save();
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillStyle = textColor;
    if (photo) {
      context.shadowColor = "rgba(0, 0, 0, 0.42)";
      context.shadowBlur = 18;
      context.shadowOffsetY = 8;
    }
    context.font = `${fitted.weight} ${fitted.size}px ${FONT_SANS}`;
    const blockHeight = fitted.lines.length * fitted.lineHeight;
    const startY = 760 - blockHeight / 2;
    fitted.lines.forEach((line, index) => {
      const lineText = String(line).trim();
      if (!lineText) {
        return;
      }
      context.textAlign = "center";
      context.fillText(lineText, width / 2, startY + index * fitted.lineHeight);
    });
    context.restore();

    context.save();
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = photo ? "rgba(255,253,249,0.86)" : theme.text;
    context.globalAlpha = photo ? 1 : 0.72;
    context.font = `550 26px ${FONT_SANS}`;
    context.fillText(`${scene.emoji}  ${scene.name}`, 106, 1260);

    context.strokeStyle = photo ? "rgba(255, 255, 255, 0.4)" : theme.text;
    context.globalAlpha = 0.26;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(106, 1298);
    context.lineTo(282, 1298);
    context.stroke();
    context.restore();
  }

  function drawMagazineLayout(context, width, height, options) {
    const { text, scene, photo, theme, textColor } = options;

    context.save();
    context.textAlign = "left";
    context.textBaseline = "top";
    context.globalAlpha = photo ? 1 : 0.82;
    context.fillStyle = textColor;
    context.font = `700 38px ${FONT_SANS}`;
    context.fillText(scene.emoji, 110, 151);
    context.font = `700 28px ${FONT_SANS}`;
    context.fillText(`${scene.name}手记`, 177, 157);

    context.globalAlpha = photo ? 0.35 : 0.22;
    context.strokeStyle = textColor;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(110, 224);
    context.lineTo(970, 224);
    context.stroke();
    context.restore();

    const fitted = fitTextBlock(context, text, {
      maxWidth: 846,
      maxHeight: 642,
      maxFont: 83,
      minFont: 36,
      lineHeightRatio: 1.5,
      weight: 650,
      family: FONT_SERIF
    });

    context.save();
    context.textAlign = "left";
    context.textBaseline = "top";
    context.fillStyle = textColor;
    if (photo) {
      context.shadowColor = "rgba(0, 0, 0, 0.38)";
      context.shadowBlur = 16;
      context.shadowOffsetY = 7;
    }
    context.font = `${fitted.weight} ${fitted.size}px ${FONT_SERIF}`;
    const blockHeight = fitted.lines.length * fitted.lineHeight;
    const startY = 760 - blockHeight / 2;
    fitted.lines.forEach((line, index) => {
      context.fillText(line, 112, startY + index * fitted.lineHeight);
    });
    context.restore();

    context.save();
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = photo ? "rgba(255,253,249,0.88)" : theme.text;
    context.globalAlpha = photo ? 1 : 0.7;
    context.font = `550 25px ${FONT_SANS}`;
    context.fillText(`${scene.emoji}  ${scene.name} / DIARY`, 112, 1264);
    context.globalAlpha = photo ? 0.42 : 0.22;
    context.strokeStyle = textColor;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(112, 1208);
    context.lineTo(970, 1208);
    context.stroke();
    context.restore();
  }

  function drawPolaroidCard(context, width, height, options) {
    const { text, scene, photo, theme, date } = options;

    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, theme.gradient[0]);
    background.addColorStop(1, theme.gradient[1]);
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    drawBackgroundGlow(context, width, height, theme);
    drawPaperGrain(context, width, height, theme, true);

    const frameX = 66;
    const frameY = 70;
    const frameWidth = 948;
    const frameHeight = 1300;
    context.save();
    context.shadowColor = "rgba(30, 22, 16, 0.26)";
    context.shadowBlur = 46;
    context.shadowOffsetY = 22;
    roundedRect(context, frameX, frameY, frameWidth, frameHeight, 8);
    context.fillStyle = "#fdfaf3";
    context.fill();
    context.restore();

    const photoX = 112;
    const photoY = 116;
    const photoWidth = 856;
    const photoHeight = 900;
    context.save();
    roundedRect(context, photoX, photoY, photoWidth, photoHeight, 2);
    context.clip();

    if (photo) {
      drawCoverImage(context, photo, photoX, photoY, photoWidth, photoHeight);
      context.fillStyle = "rgba(18, 13, 17, 0.43)";
      context.fillRect(photoX, photoY, photoWidth, photoHeight);
      const overlay = context.createLinearGradient(0, photoY, 0, photoY + photoHeight);
      overlay.addColorStop(0, "rgba(12, 9, 12, 0.08)");
      overlay.addColorStop(1, "rgba(12, 9, 12, 0.38)");
      context.fillStyle = overlay;
      context.fillRect(photoX, photoY, photoWidth, photoHeight);
    } else {
      const inner = context.createLinearGradient(photoX, photoY, photoX + photoWidth, photoY + photoHeight);
      inner.addColorStop(0, theme.gradient[0]);
      inner.addColorStop(0.56, theme.bg);
      inner.addColorStop(1, theme.gradient[1]);
      context.fillStyle = inner;
      context.fillRect(photoX, photoY, photoWidth, photoHeight);
      drawBackgroundGlow(context, width, height, theme);
      drawPaperGrain(context, width, height, theme, false);
    }

    context.globalAlpha = photo ? 0.22 : 0.12;
    context.font = `250px ${FONT_EMOJI}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(scene.emoji, photoX + photoWidth - 126, photoY + photoHeight - 120);
    context.globalAlpha = 1;

    const textColor = photo ? "#fffdf9" : theme.text;
    const fitted = fitTextBlock(context, text, {
      maxWidth: 726,
      maxHeight: 646,
      maxFont: 79,
      minFont: 34,
      lineHeightRatio: 1.45,
      weight: 650,
      family: FONT_SANS
    });

    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillStyle = textColor;
    if (photo) {
      context.shadowColor = "rgba(0, 0, 0, 0.4)";
      context.shadowBlur = 16;
      context.shadowOffsetY = 6;
    }
    context.font = `${fitted.weight} ${fitted.size}px ${FONT_SANS}`;
    const blockHeight = fitted.lines.length * fitted.lineHeight;
    const startY = photoY + photoHeight / 2 - blockHeight / 2;
    fitted.lines.forEach((line, index) => {
      context.fillText(line, width / 2, startY + index * fitted.lineHeight);
    });
    context.shadowColor = "transparent";
    context.restore();

    context.save();
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = "#8e7a65";
    context.font = `500 24px ${FONT_SANS}`;
    context.fillText(`${scene.emoji}  ${scene.name}`, 118, 1100);

    context.fillStyle = "#3d332a";
    context.font = `600 31px ${FONT_SERIF}`;
    context.fillText(formatCardDate(date), 118, 1155);

    context.globalAlpha = 0.35;
    context.strokeStyle = "#3d332a";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(118, 1210);
    context.lineTo(530, 1210);
    context.stroke();
    context.restore();

    drawPolaroidWatermark(context, width, height);
  }

  function drawInsetFrame(context, width, height, textColor, photo) {
    context.save();
    context.globalAlpha = photo ? 0.25 : 0.15;
    context.strokeStyle = textColor;
    context.lineWidth = 2;
    roundedRect(context, 34, 34, width - 68, height - 68, 40);
    context.stroke();
    context.restore();
  }

  function drawSceneDecor(context, width, height, scene, color, layout) {
    context.save();
    context.globalAlpha = 0.11;
    context.fillStyle = color;
    context.textBaseline = "middle";
    context.font = `230px ${FONT_EMOJI}`;
    context.textAlign = "right";
    context.fillText(scene.emoji, width - 72, height - 172);
    context.globalAlpha = 0.075;
    context.font = `100px ${FONT_EMOJI}`;
    context.textAlign = "left";
    context.fillText(scene.emoji, 92, 335);
    context.restore();

    if (layout === "center") {
      context.save();
      context.globalAlpha = 0.22;
      context.fillStyle = color;
      context.beginPath();
      context.arc(width / 2, 166, 3, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawBackgroundGlow(context, width, height, theme) {
    context.save();
    context.globalAlpha = 0.48;
    context.fillStyle = theme.soft;
    context.beginPath();
    context.arc(width - 110, 140, 275, 0, Math.PI * 2);
    context.fill();

    context.globalAlpha = 0.35;
    context.fillStyle = theme.accent;
    context.beginPath();
    context.arc(62, height - 160, 220, 0, Math.PI * 2);
    context.fill();

    context.globalAlpha = 0.3;
    context.strokeStyle = theme.accent;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(width - 160, 260, 110, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawPaperGrain(context, width, height, theme, light) {
    const random = mulberry32(1949 + width + height);
    context.save();
    context.fillStyle = light ? "rgba(255, 255, 255, 0.15)" : "rgba(40, 28, 18, 0.045)";
    for (let index = 0; index < 360; index += 1) {
      const x = Math.floor(random() * width);
      const y = Math.floor(random() * height);
      const size = random() > 0.75 ? 2 : 1;
      context.globalAlpha = random() * 0.46 + 0.1;
      context.fillRect(x, y, size, size);
    }
    context.restore();

    context.save();
    context.globalAlpha = 0.2;
    context.strokeStyle = theme.accent;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, height * 0.76);
    context.lineTo(width, height * 0.62);
    context.stroke();
    context.restore();
  }

  function drawWatermark(context, width, height, color, photo) {
    context.save();
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.fillStyle = color;
    context.globalAlpha = photo ? 0.72 : 0.48;
    context.font = `500 23px ${FONT_SANS}`;
    context.fillText("朋友圈嘴替", width - 104, height - 65);

    context.globalAlpha = photo ? 0.65 : 0.4;
    context.beginPath();
    context.arc(width - 78, height - 66, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPolaroidWatermark(context, width, height) {
    context.save();
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.fillStyle = "#8e7a65";
    context.globalAlpha = 0.68;
    context.font = `500 22px ${FONT_SANS}`;
    context.fillText("朋友圈嘴替", width - 118, height - 111);

    context.globalAlpha = 0.52;
    context.beginPath();
    context.arc(width - 94, height - 112, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawCoverImage(context, image, x, y, width, height) {
    const scale = Math.max(width / image.width, height / image.height);
    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    const drawX = x + (width - drawWidth) / 2;
    const drawY = y + (height - drawHeight) / 2;
    context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  }

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function wrapCanvasText(context, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text).replace(/\r\n/g, "\n").split("\n");

    paragraphs.forEach((paragraph) => {
      if (!paragraph) {
        lines.push("");
        return;
      }
      let line = "";
      Array.from(paragraph).forEach((character) => {
        const testLine = line + character;
        if (line && context.measureText(testLine).width > maxWidth) {
          const wrappedLine = line.replace(/^\s+|\s+$/g, "");
          if (wrappedLine) {
            lines.push(wrappedLine);
          }
          line = character.replace(/^\s+/g, "");
        } else {
          line = testLine;
        }
      });
      const finalLine = line.replace(/^\s+|\s+$/g, "");
      if (finalLine) {
        lines.push(finalLine);
      }
    });

    return lines;
  }

  function fitTextBlock(context, text, options) {
    const {
      maxWidth,
      maxHeight,
      maxFont,
      minFont,
      lineHeightRatio,
      weight,
      family
    } = options;
    let size = maxFont;
    let lines = [];
    let lineHeight = size * lineHeightRatio;

    for (; size >= minFont; size -= 2) {
      context.font = `${weight} ${size}px ${family}`;
      lines = wrapCanvasText(context, text, maxWidth);
      lineHeight = size * lineHeightRatio;
      if (lines.length * lineHeight <= maxHeight) {
        return { size, lines, lineHeight, weight, family };
      }
    }

    context.font = `${weight} ${minFont}px ${family}`;
    lines = wrapCanvasText(context, text, maxWidth);
    return {
      size: minFont,
      lines,
      lineHeight: minFont * lineHeightRatio,
      weight,
      family
    };
  }

  function mulberry32(seed) {
    let value = seed >>> 0;
    return function random() {
      value += 0x6d2b79f5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const FONT_SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  const FONT_SERIF = '"Songti SC", "STSong", "Times New Roman", serif';
  const FONT_EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  function renderPoster() {
    if (!state.poster.isOpen) {
      return;
    }
    if (state.poster.photo && !state.poster.photo.complete) {
      return;
    }
    drawPosterCard();
  }

  function handleTrackScroll() {
    if (state.scrollRaf) {
      return;
    }
    if (performance.now() < state.scrollLockUntil) {
      window.clearTimeout(state.scrollUnlockTimer);
      state.scrollUnlockTimer = window.setTimeout(() => {
        state.scrollUnlockTimer = 0;
        handleTrackScroll();
      }, Math.max(40, state.scrollLockUntil - performance.now() + 40));
      return;
    }
    state.scrollRaf = window.requestAnimationFrame(() => {
      state.scrollRaf = 0;
      if (!state.currentSet) {
        return;
      }
      const trackRect = el.resultTrack.getBoundingClientRect();
      const trackCenter = trackRect.left + trackRect.width / 2;
      let closest = state.currentSet.activeIndex;
      let closestDistance = Infinity;

      el.resultTrack.querySelectorAll(".result-card").forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const distance = Math.abs(center - trackCenter);
        if (distance < closestDistance) {
          closestDistance = distance;
          closest = index;
        }
      });

      if (closest !== state.currentSet.activeIndex) {
        syncActiveCard(closest, { scroll: false });
      }
    });
  }

  function bindEvents() {
    el.sceneScroller.addEventListener("click", (event) => {
      const button = event.target.closest("[data-scene]");
      if (button) {
        selectScene(button.dataset.scene);
      }
    });

    el.styleGrid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-style]");
      if (button) {
        selectStyle(button.dataset.style);
      }
    });

    el.detailInput.addEventListener("input", () => {
      updateDetailUi();
      const length = el.detailInput.value.length;
      if (el.detailInput.parentElement) {
        el.detailInput.parentElement.classList.toggle("has-value", length > 0);
      }
    });

    el.detailInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleGenerate();
      }
    });

    el.generateBtn.addEventListener("click", handleGenerate);
    el.copyBtn.addEventListener("click", copyActiveCopy);
    el.refreshBtn.addEventListener("click", handleRefresh);
    el.favBtn.addEventListener("click", toggleFavorite);
    el.posterBtn.addEventListener("click", openPosterDialog);

    el.resultTrack.addEventListener("scroll", handleTrackScroll, { passive: true });

    el.resultDots.addEventListener("click", (event) => {
      const dot = event.target.closest(".dot");
      if (!dot) {
        return;
      }
      syncActiveCard(Number(dot.dataset.index), { scroll: true });
    });

    const goToAdjacentCard = (delta) => {
      if (!state.currentSet) {
        return;
      }
      const target = state.currentSet.activeIndex + delta;
      if (target < 0 || target >= state.currentSet.items.length) {
        return;
      }
      syncActiveCard(target, { scroll: true });
    };

    if (el.prevBtn) {
      el.prevBtn.addEventListener("click", () => goToAdjacentCard(-1));
    }
    if (el.nextBtn) {
      el.nextBtn.addEventListener("click", () => goToAdjacentCard(1));
    }

    el.tabbar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tab]");
      if (button) {
        switchTab(button.dataset.tab);
      }
    });

    document.querySelectorAll("[data-go-create]").forEach((button) => {
      button.addEventListener("click", () => {
        switchTab("create");
        window.setTimeout(() => {
          scrollNodeIntoView(state.currentSet ? el.resultSection : el.generateBtn, "center");
        }, 100);
      });
    });

    el.favoritesList.addEventListener("click", (event) => {
      const actionButton = event.target.closest("[data-action]");
      const card = event.target.closest(".saved-card");
      if (!actionButton || !card) {
        return;
      }
      const favorite = findFavoriteById(card.dataset.id);
      if (!favorite) {
        return;
      }
      if (actionButton.dataset.action === "copy") {
        copyFavoriteItem(favorite);
      } else if (actionButton.dataset.action === "remove") {
        removeFavoriteById(card.dataset.id);
      }
    });

    el.historyList.addEventListener("click", (event) => {
      const actionButton = event.target.closest("[data-action]");
      const card = event.target.closest(".saved-card");
      if (!actionButton || !card) {
        return;
      }
      const batch = findHistoryById(card.dataset.id);
      if (!batch) {
        return;
      }
      if (actionButton.dataset.action === "copy") {
        copyHistoryBatch(batch);
      } else if (actionButton.dataset.action === "restore") {
        restoreHistoryBatch(card.dataset.id);
      }
    });

    el.clearHistoryBtn.addEventListener("click", () => {
      if (state.history.length > 0) {
        openDialog(el.clearDialog);
      }
    });

    el.confirmClearBtn.addEventListener("click", () => {
      state.history = [];
      saveHistory();
      renderHistory();
      updateCounts();
      closeDialog(el.clearDialog);
      showToast("历史记录已清空");
    });

    el.layoutSwitcher.addEventListener("click", (event) => {
      const button = event.target.closest("[data-layout]");
      if (!button) {
        return;
      }
      state.poster.layout = button.dataset.layout;
      syncLayoutButtons();
      renderPoster();
    });

    el.photoInput.addEventListener("change", () => {
      const files = el.photoInput.files;
      handlePhotoUpload(files && files.length ? files[0] : null);
    });

    el.removePhotoBtn.addEventListener("click", removePosterPhoto);
    el.downloadBtn.addEventListener("click", handleDownloadPoster);

    el.posterDialog.addEventListener("close", () => {
      state.poster.isOpen = false;
      cleanPosterPhoto();
      el.removePhotoBtn.hidden = true;
      renderPosterHintDefault();
    });

    el.eggWriteBtn.addEventListener("click", () => {
      closeDialog(el.eggDialog);
      window.setTimeout(() => {
        el.detailInput.focus();
        scrollNodeIntoView(el.detailInput, "center");
      }, 100);
    });

    document.querySelectorAll("[data-dialog-close]").forEach((button) => {
      button.addEventListener("click", () => {
        closeDialog(button.closest("dialog"));
      });
    });

    [el.posterDialog, el.eggDialog, el.clearDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          closeDialog(dialog);
        }
      });
    });

    window.addEventListener("pagehide", () => {
      window.clearTimeout(state.toastTimer);
      cleanPosterPhoto();
    });
  }

  function renderPosterHintDefault() {
    restorePosterHint();
  }

  function init() {
    bindEvents();
    try {
      renderSceneOptions();
      renderStyleOptions();
      renderLayoutOptions();
      updateCounts();
      renderFavorites();
      renderHistory();
      updateDetailUi();
      syncSelectionUI(false);
    } catch (error) {
      console.error("页面装饰初始化失败，生成功能仍可使用", error);
    }
  }

  try {
    init();
  } catch (error) {
    console.error("页面初始化失败", error);
    try {
      el.generateBtn.addEventListener("click", handleGenerate);
    } catch (innerError) {
      // Nothing else can be done if the core button is unavailable.
    }
  }
})();
