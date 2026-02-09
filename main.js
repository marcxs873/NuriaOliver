const qs = (sel, root = document) => root.querySelector(sel);

// Marca para CSS (progresive enhancement)
document.documentElement.classList.add("js");

const state = {
  reduceMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  scroll01: 0,
  tiltEnabled: true,
};

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function mountSectionTransitions() {
  const pulse = (el) => {
    if (!el || state.reduceMotion) return;

    const section = el.classList?.contains("section")
      ? el
      : el.closest?.(".section") ?? el.querySelector?.(".section") ?? null;
    if (!section) return;

    section.classList.remove("is-target");
    // Force reflow to restart animation
    void section.offsetWidth;
    section.classList.add("is-target");

    window.clearTimeout(section.__pulseTimer);
    section.__pulseTimer = window.setTimeout(() => {
      section.classList.remove("is-target");
    }, 750);
  };

  const scrollToHash = (hash) => {
    const id = (hash || "").replace(/^#/, "");
    if (!id) return;

    const target = document.getElementById(id);
    if (!target) return;

    const behavior = state.reduceMotion ? "auto" : "smooth";
    target.scrollIntoView({ behavior, block: "start" });
    pulse(target);
  };

  // Initial hash (if present)
  if (location.hash) {
    // Defer so layout is ready
    requestAnimationFrame(() => scrollToHash(location.hash));
  }

  // Click interception for internal links
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target?.closest?.('a[href^="#"]');
      if (!a) return;

      const href = a.getAttribute("href") || "";
      if (href === "#" || href === "#0") return;

      const id = href.replace(/^#/, "");
      const target = document.getElementById(id);
      if (!target) return;

      e.preventDefault();
      if (location.hash !== href) history.pushState(null, "", href);
      scrollToHash(href);
    },
    { capture: true }
  );

  // Back/forward / manual hash edits
  window.addEventListener("hashchange", () => scrollToHash(location.hash));
}

function mountActiveNav() {
  const headerLinks = Array.from(document.querySelectorAll(".topbar .nav a[href^=\"#\"]"));
  const footerLinks = Array.from(document.querySelectorAll(".footer a[href^=\"#\"]"));
  const allLinks = [...headerLinks, ...footerLinks];
  if (!allLinks.length) return;

  const linkGroups = new Map();
  for (const a of allLinks) {
    const href = a.getAttribute("href") || "";
    if (!href.startsWith("#") || href.length < 2) continue;
    if (!linkGroups.has(href)) linkGroups.set(href, []);
    linkGroups.get(href).push(a);
  }

  const sectionOrder = headerLinks
    .map((a) => a.getAttribute("href") || "")
    .filter((href) => href.startsWith("#") && href.length > 1)
    .filter((href, i, arr) => arr.indexOf(href) === i);

  const sections = sectionOrder
    .map((href) => document.getElementById(href.slice(1)))
    .filter(Boolean);
  if (!sections.length) return;

  const clearActive = () => {
    for (const [, group] of linkGroups) {
      for (const el of group) el.classList.remove("is-active");
    }
  };

  const setActive = (href) => {
    clearActive();
    const group = linkGroups.get(href);
    if (!group) return;
    for (const el of group) el.classList.add("is-active");
  };

  let rafId = 0;
  const update = () => {
    rafId = 0;

    const header = document.querySelector(".topbar");
    const headerH = header ? Math.ceil(header.getBoundingClientRect().height) : 0;
    const y = window.scrollY + headerH + 8;

    let activeHref = null;
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      const top = sec.getBoundingClientRect().top + window.scrollY;
      if (top <= y) activeHref = `#${sec.id}`;
    }

    if (!activeHref) {
      clearActive();
      return;
    }

    setActive(activeHref);
  };

  const onScroll = () => {
    if (rafId) return;
    rafId = requestAnimationFrame(update);
  };

  update();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.addEventListener("hashchange", onScroll);
}

function mountVideoModal() {
  const modal = qs("#videoModal");
  const closeBtn = qs("#videoModalClose");
  const mount = qs("#videoModalMount");
  const video = qs("#video");
  const wrap = video?.closest?.(".videoWrap") ?? null;
  if (!modal || !mount || !video || !wrap) return;

  const placeholder = document.createComment("videoWrap-placeholder");
  let isOpen = false;
  let lastTime = 0;

  const setHidden = (hidden) => {
    if (hidden) {
      modal.setAttribute("hidden", "");
      modal.setAttribute("aria-hidden", "true");
    } else {
      modal.removeAttribute("hidden");
      modal.setAttribute("aria-hidden", "false");
    }
  };

  const open = async () => {
    if (isOpen) return;
    isOpen = true;

    lastTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;

    // Move the wrap into the modal
    wrap.parentNode?.insertBefore(placeholder, wrap);
    mount.appendChild(wrap);

    document.body.classList.add("modal-open");
    setHidden(false);
    closeBtn?.focus?.();

    try {
      if (lastTime > 0) video.currentTime = lastTime;
      await video.play();
    } catch {
      // ignore autoplay errors; user can press play again
    }
  };

  const close = () => {
    if (!isOpen) return;
    isOpen = false;

    lastTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    video.pause();

    // Restore wrap back to its original place
    placeholder.parentNode?.insertBefore(wrap, placeholder);
    placeholder.parentNode?.removeChild(placeholder);

    document.body.classList.remove("modal-open");
    setHidden(true);

    // Keep position so user can continue later
    try {
      if (lastTime > 0) video.currentTime = lastTime;
    } catch {
      // ignore
    }
  };

  // Open when user hits play
  video.addEventListener(
    "play",
    () => {
      if (!isOpen) void open();
    },
    { passive: true }
  );

  // Close handlers
  modal.addEventListener("click", (e) => {
    const target = e.target;
    if (target?.matches?.("[data-modal-close]")) close();
  });
  closeBtn?.addEventListener("click", close);
  window.addEventListener("keydown", (e) => {
    if (!isOpen) return;
    if (e.key === "Escape") close();
  });
}

function mountContent() {
  const data = window.PROFILE;
  if (!data) return;

  const setImgFallback = (img, fallbackSrc) => {
    if (!img) return;
    if (img.dataset.fallbackBound === "true") return;
    img.dataset.fallbackBound = "true";
    img.addEventListener(
      "error",
      () => {
        if (img.dataset.didFallback === "true") return;
        img.dataset.didFallback = "true";
        img.src = fallbackSrc;
      },
      { once: true }
    );
  };

  const nameEl = qs("#name");
  const portraitName = qs("#portraitName");
  const portraitRole = qs("#portraitRole");
  const portraitImg = qs("#portraitImg");

  if (nameEl) nameEl.textContent = data.name ?? "";
  if (portraitName) portraitName.textContent = data.name ?? "";
  if (qs("#headline")) qs("#headline").textContent = data.headline ?? "";
  if (qs("#specialty")) qs("#specialty").textContent = data.specialty ?? "";
  if (qs("#institution")) qs("#institution").textContent = data.institution ?? "";
  if (qs("#impact")) qs("#impact").textContent = data.impact ?? "";

  if (portraitRole) portraitRole.textContent = data.portrait?.role ?? "";
  if (portraitImg) {
    setImgFallback(portraitImg, "assets/portrait.svg");
    portraitImg.src = data.portrait?.src ?? "assets/portrait.svg";
    portraitImg.alt = data.portrait?.alt ?? "Retrato";
  }

  // Fallbacks para la galería si no hay JPG todavía
  for (const img of document.querySelectorAll(".mediaGrid img")) {
    const src = img.getAttribute("src") || "";
    if (src.includes("lab")) setImgFallback(img, "assets/lab.svg");
    else if (src.includes("conference")) setImgFallback(img, "assets/conference.svg");
    else setImgFallback(img, "assets/portrait.svg");
  }

  if (qs("#bioLead")) qs("#bioLead").textContent = data.bio?.lead ?? "";
  if (qs("#bioLong")) qs("#bioLong").textContent = data.bio?.long ?? "";

  if (qs("#quote")) qs("#quote").textContent = `“${data.quote?.text ?? ""}”`;
  if (qs("#quoteBy")) qs("#quoteBy").textContent = `— ${data.quote?.by ?? ""}`;

  const metrics = data.metrics ?? [];
  const m1 = metrics[0] ?? { n: "", l: "" };
  const m2 = metrics[1] ?? { n: "", l: "" };
  const m3 = metrics[2] ?? { n: "", l: "" };
  if (qs("#metric1N")) qs("#metric1N").textContent = m1.n;
  if (qs("#metric1L")) qs("#metric1L").textContent = m1.l;
  if (qs("#metric2N")) qs("#metric2N").textContent = m2.n;
  if (qs("#metric2L")) qs("#metric2L").textContent = m2.l;
  if (qs("#metric3N")) qs("#metric3N").textContent = m3.n;
  if (qs("#metric3L")) qs("#metric3L").textContent = m3.l;

  const timeline = qs("#timeline");
  if (timeline) {
    timeline.innerHTML = "";
    for (const item of data.timeline ?? []) {
      const li = document.createElement("li");
      li.className = "timelineItem reveal";
      li.innerHTML = `
        <div class="timelineItem__year">${item.year ?? ""}</div>
        <div>
          <h3 class="timelineItem__title">${item.title ?? ""}</h3>
          <p class="timelineItem__desc">${item.desc ?? ""}</p>
        </div>
      `;
      timeline.appendChild(li);
    }
  }

  const pillRender = (id, arr) => {
    const wrap = qs(id);
    if (!wrap) return;
    wrap.innerHTML = "";
    for (const v of arr ?? []) {
      const el = document.createElement("span");
      el.className = "pill";
      el.textContent = v;
      wrap.appendChild(el);
    }
  };

  pillRender("#areas", data.knowledge?.areas);
  pillRender("#tools", data.knowledge?.tools);
  pillRender("#skills", data.knowledge?.skills);

  const achievements = qs("#achievements");
  if (achievements) {
    achievements.innerHTML = "";
    for (const a of data.achievements ?? []) {
      const card = document.createElement("article");
      card.className = "cardItem reveal";
      card.innerHTML = `
        <div class="cardItem__k" aria-hidden="true"></div>
        <h3 class="cardItem__t">${a.title ?? ""}</h3>
        <p class="cardItem__d">${a.desc ?? ""}</p>
      `;
      achievements.appendChild(card);
    }
  }

  if (qs("#footerTitle")) qs("#footerTitle").textContent = data.footer?.title ?? data.name ?? "";
  if (qs("#footerSubtitle")) qs("#footerSubtitle").textContent = data.footer?.subtitle ?? "";
}

function mountReveal() {
  if (state.reduceMotion) {
    for (const el of document.querySelectorAll(".reveal")) el.classList.add("is-visible");
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          obs.unobserve(e.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -10% 0px" }
  );

  for (const el of document.querySelectorAll(".reveal")) obs.observe(el);
}

function mountTilt() {
  if (state.reduceMotion) return;

  const items = Array.from(document.querySelectorAll("[data-tilt]"));
  if (!items.length) return;

  const maxDeg = 7;

  function onMove(e) {
    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - y) * maxDeg;
    const ry = (x - 0.5) * maxDeg;
    target.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(0)`;
  }

  function onLeave(e) {
    e.currentTarget.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
  }

  for (const el of items) {
    el.addEventListener("mousemove", onMove, { passive: true });
    el.addEventListener("mouseleave", onLeave, { passive: true });
  }
}

function mountScrollProgress() {
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? window.scrollY / max : 0;
    state.scroll01 = clamp01(p);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}

function mountQASummary() {
  const form = qs("#qaForm");
  const input = qs("#qaInput");
  const answer = qs("#qaAnswer");
  const clearBtn = qs("#qaClear");
  const helpBtn = qs("#qaHelp");
  if (!form || !input || !answer) return;

  const STOP = new Set([
    "a",
    "al",
    "algo",
    "algunas",
    "algunos",
    "ante",
    "bajo",
    "con",
    "como",
    "contra",
    "cual",
    "cuales",
    "cuando",
    "de",
    "del",
    "desde",
    "donde",
    "dos",
    "el",
    "ella",
    "ellas",
    "ellos",
    "en",
    "entre",
    "era",
    "es",
    "esa",
    "esas",
    "ese",
    "esos",
    "esta",
    "estas",
    "este",
    "estos",
    "fue",
    "ha",
    "hacia",
    "han",
    "hay",
    "la",
    "las",
    "lo",
    "los",
    "mas",
    "me",
    "mi",
    "mis",
    "muy",
    "ni",
    "no",
    "o",
    "para",
    "pero",
    "por",
    "porque",
    "que",
    "quien",
    "quienes",
    "se",
    "sin",
    "sobre",
    "su",
    "sus",
    "tambien",
    "te",
    "tu",
    "tus",
    "un",
    "una",
    "uno",
    "unos",
    "y",
    "ya",
  ]);

  const stripAccents = (s) =>
    (s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const norm = (s) =>
    stripAccents(String(s || ""))
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

  const tokens = (s) =>
    norm(s)
      .split(" ")
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !STOP.has(t));

  const splitSentences = (text) => {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return [];
    return t
      .split(/(?<=[\.!\?])\s+(?=[A-ZÁÉÍÓÚÑ])/g)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20);
  };

  const buildCorpus = () => {
    const corpus = [];
    const data = window.PROFILE;

    if (data) {
      corpus.push(`${data.name ?? ""}. ${data.headline ?? ""}`.trim());
      corpus.push(`Especialidad: ${data.specialty ?? ""}. Institución: ${data.institution ?? ""}.`);
      if (data.impact) corpus.push(`Impacto: ${data.impact}`);

      // Sentencias derivadas para preguntas comunes
      if (data.specialty) corpus.push(`${data.name ?? ""} se dedica a ${data.specialty}.`.trim());
      if (data.institution) corpus.push(`Actualmente trabaja en ${data.institution}.`);
      if (data.impact) corpus.push(`Su trabajo se centra en ${data.impact}.`);

      if (data.bio?.lead) corpus.push(data.bio.lead);
      if (data.bio?.long) corpus.push(data.bio.long);
      if (Array.isArray(data.timeline)) {
        for (const it of data.timeline) {
          corpus.push(`${it.year ?? ""} — ${it.title ?? ""}. ${it.desc ?? ""}`.trim());
        }
      }
      if (Array.isArray(data.achievements)) {
        for (const a of data.achievements) {
          corpus.push(`${a.title ?? ""}. ${a.desc ?? ""}`.trim());
        }
      }
      const k = data.knowledge;
      if (k?.areas?.length) corpus.push(`Áreas: ${k.areas.join(", ")}.`);
      if (k?.tools?.length) corpus.push(`Herramientas: ${k.tools.join(", ")}.`);
      if (k?.skills?.length) corpus.push(`Competencias: ${k.skills.join(", ")}.`);
    }

    // Also use visible text from the page (helps if content changes)
    for (const sec of document.querySelectorAll("main .section")) {
      const text = sec.textContent || "";
      const cleaned = text.replace(/\s+/g, " ").trim();
      if (cleaned.length > 40) corpus.push(cleaned);
    }

    const sentences = [];
    for (const chunk of corpus) {
      for (const s of splitSentences(chunk)) sentences.push(s);
    }

    // Dedupe
    const seen = new Set();
    return sentences.filter((s) => {
      const key = norm(s);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  let corpusSentences = buildCorpus();

  const helpText =
    "**Ayuda (comandos y ejemplos)**\n\n" +
    "Comandos:\n" +
    "- /ayuda (o /help): muestra esta lista\n\n" +
    "Preguntas que puedes hacer:\n" +
    "- ¿A qué se dedica?\n" +
    "- ¿Cuál es su especialidad?\n" +
    "- ¿Dónde trabaja / en qué institución?\n" +
    "- ¿Cuál es el impacto de su trabajo?\n" +
    "- Resume su trayectoria\n" +
    "- ¿Qué logros o premios destacan?\n" +
    "- ¿Qué conocimientos y habilidades tiene?\n" +
    "- Dame un resumen de toda la página";

  const answerWholePage = () => {
    const data = window.PROFILE;
    if (!data) return "Esta página no tiene datos cargados todavía.";

    const lines = [];
    lines.push(`**${data.name ?? ""}**`);
    if (data.headline) lines.push(data.headline);
    if (data.specialty) lines.push(`Especialidad: ${data.specialty}.`);
    if (data.institution) lines.push(`Institución: ${data.institution}.`);
    if (data.bio?.lead) lines.push(`Bio: ${data.bio.lead}`);
    if (Array.isArray(data.achievements) && data.achievements.length) {
      lines.push(`Logros: ${data.achievements.slice(0, 3).map((a) => a.title).filter(Boolean).join(" · ")}.`);
    }
    if (Array.isArray(data.timeline) && data.timeline.length) {
      const last = data.timeline.slice(-2).map((t) => `${t.year ?? ""} ${t.title ?? ""}`.trim()).filter(Boolean);
      if (last.length) lines.push(`Trayectoria: ${last.join(" · ")}.`);
    }
    return lines.join("\n\n");
  };

  const formatAnswer = (text) => {
    // Minimal markdown-like bold support for **...** (safe)
    const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
    answer.textContent = "";
    for (const part of parts) {
      const m = part.match(/^\*\*([^*]+)\*\*$/);
      if (m) {
        const strong = document.createElement("strong");
        strong.textContent = m[1];
        answer.appendChild(strong);
      } else {
        answer.appendChild(document.createTextNode(part));
      }
    }
  };

  const respond = (q) => {
    const qNorm = norm(q);
    if (!qNorm) {
      formatAnswer("Escribe una pregunta para poder responder.");
      return;
    }

    // Command: help
    if (
      qNorm === "/ayuda" ||
      qNorm === "ayuda" ||
      qNorm === "?" ||
      qNorm === "/help" ||
      qNorm === "help" ||
      qNorm.startsWith("/ayuda ") ||
      qNorm.startsWith("/help ")
    ) {
      formatAnswer(helpText);
      return;
    }

    const data = window.PROFILE;
    const includesAny = (arr) => arr.some((s) => qNorm.includes(norm(s)));
    const replyFromProfile = (kind) => {
      if (!data) return null;
      const name = data.name ?? "";
      const specialty = data.specialty ?? "";
      const institution = data.institution ?? "";
      const impact = data.impact ?? "";

      if (kind === "who") {
        const parts = [];
        parts.push(`**${name}**`);
        if (data.headline) parts.push(data.headline);
        if (specialty) parts.push(`Se dedica a ${specialty}.`);
        if (institution) parts.push(`Institución: ${institution}.`);
        return parts.join("\n\n");
      }

      if (kind === "dedication") {
        const parts = [];
        if (name) parts.push(`**${name}**`);
        if (specialty) parts.push(`Se dedica a ${specialty}.`);
        if (impact) parts.push(`En resumen: ${impact}`);
        if (institution) parts.push(`Actualmente está vinculada a ${institution}.`);
        return parts.filter(Boolean).join("\n\n");
      }

      if (kind === "specialty") {
        if (!specialty) return null;
        return `${name ? `**${name}**\n\n` : ""}Especialidad: ${specialty}.`;
      }

      if (kind === "institution") {
        if (!institution) return null;
        return `${name ? `**${name}**\n\n` : ""}Institución: ${institution}.`;
      }

      if (kind === "impact") {
        if (!impact) return null;
        return `${name ? `**${name}**\n\n` : ""}${impact}`;
      }

      if (kind === "timeline") {
        if (!Array.isArray(data.timeline) || !data.timeline.length) return null;
        const items = data.timeline.slice(0, 5).map((t) => `${t.year ?? ""} — ${t.title ?? ""}`.trim()).filter(Boolean);
        const tail = data.timeline.length > 5 ? "\n\n(…)": "";
        return `${name ? `**${name}**\n\n` : ""}Trayectoria (resumen):\n${items.join("\n")}${tail}`;
      }

      if (kind === "achievements") {
        if (!Array.isArray(data.achievements) || !data.achievements.length) return null;
        const items = data.achievements.slice(0, 5).map((a) => `- ${a.title ?? ""}`.trim()).filter((x) => x !== "-");
        return `${name ? `**${name}**\n\n` : ""}Logros destacados:\n${items.join("\n")}`;
      }

      if (kind === "knowledge") {
        const k = data.knowledge;
        if (!k) return null;
        const parts = [];
        if (name) parts.push(`**${name}**`);
        if (k.areas?.length) parts.push(`Áreas: ${k.areas.slice(0, 8).join(", ")}.`);
        if (k.tools?.length) parts.push(`Herramientas: ${k.tools.slice(0, 8).join(", ")}.`);
        if (k.skills?.length) parts.push(`Competencias: ${k.skills.slice(0, 8).join(", ")}.`);
        return parts.filter(Boolean).join("\n\n");
      }

      return null;
    };

    // Refresh corpus if DOM changed (content injected)
    if (!corpusSentences.length) corpusSentences = buildCorpus();

    const qToks = tokens(q);
    const wantsWhole =
      qToks.includes("resume") ||
      qToks.includes("resumen") ||
      qToks.includes("resumir") ||
      qNorm.includes("resumen de la pagina") ||
      qNorm.includes("resumen del contenido") ||
      qNorm.includes("resume la pagina");

    if (wantsWhole && (qNorm.includes("pagina") || qNorm.includes("todo") || qNorm.includes("contenido"))) {
      formatAnswer(answerWholePage());
      return;
    }

    // Intenciones frecuentes (reglas)
    if (
      includesAny([
        "a que se dedica",
        "a que se dedica?",
        "en que trabaja",
        "en que trabaja?",
        "que hace",
        "qué hace",
        "de que trabaja",
        "profesion",
        "ocupacion",
        "rol",
        "cargo",
      ])
    ) {
      const r = replyFromProfile("dedication");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["quien es", "quién es", "quien es ella", "quién es ella"])) {
      const r = replyFromProfile("who");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["especialidad", "area", "área", "campo", "a que se dedica en concreto"])) {
      const r = replyFromProfile("specialty");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["donde trabaja", "dónde trabaja", "institucion", "institución", "empresa", "fundacion", "fundación"])) {
      const r = replyFromProfile("institution");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["impacto", "por que es importante", "por qué es importante", "para que sirve", "para qué sirve"])) {
      const r = replyFromProfile("impact");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["trayectoria", "linea de tiempo", "línea de tiempo", "resume su trayectoria", "resumen trayectoria"])) {
      const r = replyFromProfile("timeline");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["logros", "premios", "reconocimientos", "que ha logrado", "qué ha logrado"])) {
      const r = replyFromProfile("achievements");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    if (includesAny(["conocimientos", "habilidades", "herramientas", "competencias", "skills"])) {
      const r = replyFromProfile("knowledge");
      if (r) {
        formatAnswer(r);
        return;
      }
    }

    const scores = corpusSentences
      .map((s) => {
        const sToks = tokens(s);
        let score = 0;
        for (const t of qToks) {
          if (sToks.includes(t)) score += 2;
          else {
            // match por prefijo para capturar variaciones (p.ej. "investig" -> "investigadora")
            if (sToks.some((st) => st.startsWith(t) || t.startsWith(st))) score += 1;
          }
        }
        // small bonus for exact substring match
        if (norm(s).includes(qNorm)) score += 3;
        // prefer tighter sentences
        score -= Math.max(0, Math.floor((s.length - 220) / 120));
        return { s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    if (!scores.length) {
      // Último intento: si hay perfil, ofrece una respuesta general útil
      const fallback = replyFromProfile("who") || answerWholePage();
      if (fallback) {
        formatAnswer(fallback);
      } else {
        formatAnswer("No encuentro esa información con claridad en la página. Prueba a preguntar por bio, trayectoria, logros, conocimientos, institución o especialidad.");
      }
      return;
    }

    const picked = [];
    const pickedKeys = new Set();
    for (const { s } of scores) {
      const key = norm(s).slice(0, 80);
      if (pickedKeys.has(key)) continue;
      pickedKeys.add(key);
      picked.push(s);
      if (picked.length >= 3) break;
    }

    formatAnswer(picked.join("\n\n"));
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    respond(input.value);
  });

  clearBtn?.addEventListener("click", () => {
    input.value = "";
    formatAnswer("Escribe una pregunta y pulsa “Responder”.");
    input.focus();
  });

  helpBtn?.addEventListener("click", () => {
    formatAnswer(helpText);
    input.focus();
  });
}

function ensureThreeLoaded() {
  if (window.THREE) return Promise.resolve(window.THREE);

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-three="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.THREE));
      existing.addEventListener("error", reject);
      return;
    }

    const s = document.createElement("script");
    s.src = "https://unpkg.com/three@0.160.0/build/three.min.js";
    s.async = true;
    s.dataset.three = "true";
    s.onload = () => resolve(window.THREE);
    s.onerror = () => reject(new Error("No se pudo cargar Three.js"));
    document.head.appendChild(s);
  });
}

async function mount3D() {
  const canvas = qs("#bg3d");
  if (!canvas) return;

  let THREE;
  try {
    THREE = await ensureThreeLoaded();
  } catch (err) {
    console.warn("Three.js no disponible; se desactiva el fondo 3D.", err);
    canvas.style.display = "none";
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.2, 6);

  const group = new THREE.Group();
  scene.add(group);

  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(4, 5, 4);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x88aaff, 0.6);
  rim.position.set(-4, -2, 2);
  scene.add(rim);

  const amb = new THREE.AmbientLight(0x88aaff, 0.35);
  scene.add(amb);

  // Neural network vibe: nodos + conexiones (más relacionado con IA)
  const net = new THREE.Group();
  group.add(net);

  const nodeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#7C5CFF"),
    roughness: 0.35,
    metalness: 0.25,
    emissive: new THREE.Color("#110A2E"),
    emissiveIntensity: 0.65,
  });

  const lineMat = new THREE.LineBasicMaterial({
    color: 0x2ce6b6,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const nodeGeo = new THREE.SphereGeometry(0.055, 14, 14);

  const layerCounts = [6, 10, 10, 6];
  const layerX = [-1.35, -0.45, 0.45, 1.35];

  const nodes = []; // { mesh, base: Vector3, phase }
  const layerNodes = [];
  for (let li = 0; li < layerCounts.length; li++) {
    const count = layerCounts[li];
    const arr = [];
    for (let i = 0; i < count; i++) {
      const y = (Math.random() - 0.5) * 1.35;
      const z = (Math.random() - 0.5) * 1.10;
      const mesh = new THREE.Mesh(nodeGeo, nodeMat);
      mesh.position.set(layerX[li], y, z);
      net.add(mesh);
      const base = mesh.position.clone();
      const phase = Math.random() * Math.PI * 2;
      nodes.push({ mesh, base, phase });
      arr.push(mesh);
    }
    layerNodes.push(arr);
  }

  // Connections between layers
  const segments = [];
  for (let li = 0; li < layerNodes.length - 1; li++) {
    const from = layerNodes[li];
    const to = layerNodes[li + 1];
    const fanout = li === 1 ? 4 : 3;
    for (const a of from) {
      for (let k = 0; k < fanout; k++) {
        const b = to[(Math.random() * to.length) | 0];
        segments.push(a.position.x, a.position.y, a.position.z);
        segments.push(b.position.x, b.position.y, b.position.z);
      }
    }
  }

  const edgeGeo = new THREE.BufferGeometry();
  const edgePos = new Float32Array(segments);
  edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePos, 3));
  const edges = new THREE.LineSegments(edgeGeo, lineMat);
  net.add(edges);

  // particles
  const pCount = 900;
  const pGeom = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const r = 6.5 * Math.random() + 0.5;
    const t = Math.random() * Math.PI * 2;
    const u = Math.acos(2 * Math.random() - 1);
    pPos[i * 3 + 0] = r * Math.sin(u) * Math.cos(t);
    pPos[i * 3 + 1] = r * Math.cos(u) * 0.55;
    pPos[i * 3 + 2] = r * Math.sin(u) * Math.sin(t);
  }
  pGeom.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.02, transparent: true, opacity: 0.55 });
  const points = new THREE.Points(pGeom, pMat);
  scene.add(points);

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;

    const p = state.scroll01;

    // scroll-driven camera + vibe
    camera.position.z = 6 - p * 1.6;
    camera.position.y = 0.2 + Math.sin(p * Math.PI * 2) * 0.1;
    camera.lookAt(0, 0, 0);

    if (!state.reduceMotion) {
      // Pequeñas oscilaciones: sensación "data flow"
      const t = now * 0.001;
      for (const n of nodes) {
        n.mesh.position.y = n.base.y + Math.sin(t * 1.15 + n.phase) * 0.04;
        n.mesh.position.z = n.base.z + Math.cos(t * 0.95 + n.phase) * 0.04;
      }

      // animación suave del conjunto
      net.rotation.y = Math.sin(now * 0.00028) * 0.22;
      net.rotation.x = Math.cos(now * 0.00022) * 0.12;
      group.rotation.z = Math.sin(now * 0.00035) * 0.06;
      points.rotation.y -= dt * 0.03;
    }

    // color shifts with scroll
    const c1 = new THREE.Color("#7C5CFF");
    const c2 = new THREE.Color("#2CE6B6");
    const mix = c1.clone().lerp(c2, p);
    nodeMat.color.copy(mix);
    nodeMat.emissiveIntensity = 0.55 + p * 0.45;
    lineMat.color.copy(mix);
    lineMat.opacity = 0.16 + (1 - Math.abs(p - 0.5) * 2) * 0.14;

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);
}

function boot() {
  mountContent();
  mountScrollProgress();
  mountReveal();
  mountTilt();
  mountSectionTransitions();
  mountActiveNav();
  mountQASummary();
  mountVideoModal();
  void mount3D();

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
