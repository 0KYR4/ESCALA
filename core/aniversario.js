// Aniversarios da equipe: quem e a pessoa deste navegador, datas (so dia e mes) e a abertura
// especial do painel no dia — parabens para o aniversariante e aviso para o resto da equipe.
(function (global) {
  "use strict";

  const TEAM_KEY = "escala_equipe_v1";
  const ME_KEY = "escala_eu";
  const SEEN_KEY = "escala_aniversario_visto";
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const CONFETTI = ["#0f235e", "#176766", "#5cb85c", "#f97316", "#facc15", "#38bdf8", "#ec4899"];

  const identity = name => String(name || "").trim().replace(/\s+/g, " ").normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function people() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(TEAM_KEY));
      return Array.isArray(saved) ? saved.filter(p => p && typeof p.name === "string") : [];
    } catch { return []; }
  }

  function me() {
    try { return global.localStorage.getItem(ME_KEY) || ""; } catch { return ""; }
  }

  function setMe(id) {
    try {
      if (id) global.localStorage.setItem(ME_KEY, id);
      else global.localStorage.removeItem(ME_KEY);
    } catch { /* Preferencia so desta sessao. */ }
  }

  function mePerson() {
    const id = me();
    return id ? people().find(p => (p.id || identity(p.name)) === id) || null : null;
  }

  // "dd/mm" digitado -> "MM-DD" guardado. Vazio apaga; invalido devolve null.
  function parseBirthday(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    const m = raw.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})$/);
    if (!m) return null;
    const day = Number(m[1]), month = Number(m[2]);
    if (month < 1 || month > 12 || day < 1) return null;
    if (day > new Date(2024, month, 0).getDate()) return null; // 2024: aceita 29/02
    return String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function formatBirthday(md) {
    if (!/^\d{2}-\d{2}$/.test(md || "")) return "";
    return md.slice(3) + "/" + md.slice(0, 2);
  }

  function longBirthday(md) {
    if (!/^\d{2}-\d{2}$/.test(md || "")) return "";
    return Number(md.slice(3)) + " de " + MONTHS[Number(md.slice(0, 2)) - 1];
  }

  function todayMD(date) {
    const d = date || new Date();
    return String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function isLeap(year) { return new Date(year, 1, 29).getDate() === 29; }

  function birthdaysToday(date) {
    const d = date || new Date();
    const md = todayMD(d);
    // Quem faz aniversario em 29/02 comemora em 28/02 nos anos que nao sao bissextos.
    const alsoLeap = md === "02-28" && !isLeap(d.getFullYear());
    return people().filter(p => p.aniversario === md || (alsoLeap && p.aniversario === "02-29"));
  }

  function firstName(name) {
    return String(name || "").trim().split(/\s+/)[0] || "";
  }

  function joinNames(names) {
    if (names.length <= 1) return names[0] || "";
    return names.slice(0, -1).join(", ") + " e " + names[names.length - 1];
  }

  // Frase curta para a pagina inicial do painel.
  function homeNote() {
    const today = birthdaysToday();
    if (!today.length) return "";
    const mine = mePerson();
    const others = today.filter(p => !mine || p.name !== mine.name).map(p => firstName(p.name));
    if (mine && today.some(p => p.name === mine.name)) {
      return others.length ? "Feliz aniversário! Hoje também é dia de " + joinNames(others) + "." : "Feliz aniversário! A equipe toda deseja um ótimo dia.";
    }
    return "Hoje é aniversário de " + joinNames(others) + ". Não esquece de dar os parabéns!";
  }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + "-" + todayMD(d);
  }

  function partyHat() {
    return '<svg class="bday-hat" viewBox="0 0 64 80" aria-hidden="true">' +
      '<defs><clipPath id="bdayHatClip"><path d="M32 6 58 74H6Z"/></clipPath></defs>' +
      '<path d="M32 6 58 74H6Z" fill="#176766"/>' +
      '<g clip-path="url(#bdayHatClip)" fill="#facc15">' +
      '<path d="M-4 40 70 18v9L-4 49Z"/><path d="M-4 64 70 42v9L-4 73Z"/></g>' +
      '<g clip-path="url(#bdayHatClip)" fill="#f97316"><circle cx="22" cy="58" r="3"/><circle cx="40" cy="36" r="2.6"/><circle cx="44" cy="62" r="2.6"/></g>' +
      '<path d="M4 72c9 5 47 5 56 0l-2 6c-9 4-43 4-52 0Z" fill="#0f235e"/>' +
      '<circle cx="32" cy="7" r="7" fill="#f97316"/><circle cx="29.5" cy="4.5" r="2.2" fill="#fff" opacity=".55"/>' +
      "</svg>";
  }

  function confetti(layer) {
    const canvas = document.createElement("canvas");
    canvas.className = "bday-confetti";
    canvas.setAttribute("aria-hidden", "true");
    layer.prepend(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    let w = 0, h = 0;
    const size = () => {
      w = global.innerWidth; h = global.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    global.addEventListener("resize", size);
    const pieces = [];
    const burst = (x, count, spread) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
        const speed = 7 + Math.random() * 9;
        pieces.push({
          x, y: h + 10, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 1.35,
          w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
          tilt: Math.random() * Math.PI, color: CONFETTI[i % CONFETTI.length], round: Math.random() < 0.25
        });
      }
    };
    burst(w * 0.15, 90, 0.9);
    burst(w * 0.85, 90, 0.9);
    let rain = 0;
    const rainTimer = setInterval(() => {
      for (let i = 0; i < 6; i++) {
        pieces.push({
          x: Math.random() * w, y: -12, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2,
          w: 6 + Math.random() * 5, h: 3 + Math.random() * 4, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
          tilt: Math.random() * Math.PI, color: CONFETTI[(rain + i) % CONFETTI.length], round: Math.random() < 0.25
        });
      }
      if (++rain > 30) clearInterval(rainTimer);
    }, 120);
    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.vy += 0.22; p.vx *= 0.985; p.vy = Math.min(p.vy, 5.5);
        p.x += p.vx + Math.sin(p.tilt) * 0.6; p.y += p.vy; p.r += p.vr; p.tilt += 0.08;
        if (p.y > h + 30) { pieces.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (pieces.length || rain <= 30) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); clearInterval(rainTimer); global.removeEventListener("resize", size); canvas.remove(); };
  }

  // Abre a celebracao. Sem opcoes: so abre se houver aniversario hoje e ainda nao foi vista hoje.
  // preview: { name, mine } mostra como fica, sem marcar como vista.
  function celebrate(options) {
    const opts = options || {};
    let today = birthdaysToday();
    const mine = mePerson();
    let isMine = Boolean(mine && today.some(p => p.name === mine.name));
    if (opts.preview) {
      today = [{ name: opts.preview.name || "Equipe" }];
      isMine = Boolean(opts.preview.mine);
    } else {
      if (!today.length) return false;
      try { if (global.localStorage.getItem(SEEN_KEY) === todayKey()) return false; } catch { /* Segue. */ }
    }
    if (document.querySelector(".bday-layer")) return false;

    const names = today.filter(p => opts.preview || !isMine || p.name !== mine.name).map(p => firstName(p.name));
    const md = opts.preview ? todayMD() : today[0].aniversario || todayMD();
    let title, text;
    if (isMine) {
      title = "Feliz aniversário, " + esc(firstName(opts.preview ? today[0].name : mine.name)) + "!";
      text = "Toda a equipe Escala deseja um ano incrível. Aproveite o seu dia!" +
        (!opts.preview && names.length ? " Hoje também é aniversário de " + esc(joinNames(names)) + "." : "");
    } else {
      title = "Hoje é aniversário de " + esc(joinNames(names)) + "!";
      text = "Não esquece de dar os parabéns. Um abraço, uma mensagem ou um bolo, vale tudo.";
    }

    const layer = document.createElement("div");
    layer.className = "bday-layer";
    layer.innerHTML =
      '<div class="bday-card" role="dialog" aria-modal="true" aria-labelledby="bdayTitle" aria-describedby="bdayText">' +
      '<div class="bday-logo">' + partyHat() + '<img src="' + (opts.logo || "assets/escala-logo.png") + '" alt="Escala Engenharia" width="240" height="72"></div>' +
      '<span class="eyebrow bday-date">' + esc(longBirthday(md)) + "</span>" +
      '<h2 class="bday-title" id="bdayTitle">' + title + "</h2>" +
      '<p class="bday-text" id="bdayText">' + text + "</p>" +
      '<button type="button" class="btn-primary bday-close">' + (isMine ? "Obrigado!" : "Combinado!") + "</button>" +
      "</div>";
    document.body.appendChild(layer);
    document.body.classList.add("bday-open");

    const reduce = global.EscalaMotion ? global.EscalaMotion.reduced() : false;
    const stopConfetti = reduce ? () => {} : confetti(layer);
    const previous = document.activeElement;
    const close = () => {
      if (!opts.preview) { try { global.localStorage.setItem(SEEN_KEY, todayKey()); } catch { /* Segue. */ } }
      layer.classList.add("is-leaving");
      document.removeEventListener("keydown", onKey);
      setTimeout(() => {
        stopConfetti(); layer.remove(); document.body.classList.remove("bday-open");
        if (previous && previous.focus) previous.focus({ preventScroll: true });
      }, reduce ? 0 : 260);
    };
    const onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "Tab") { e.preventDefault(); layer.querySelector(".bday-close").focus(); }
    };
    document.addEventListener("keydown", onKey);
    layer.querySelector(".bday-close").addEventListener("click", close);
    layer.addEventListener("click", e => { if (e.target === layer) close(); });
    requestAnimationFrame(() => layer.querySelector(".bday-close").focus({ preventScroll: true }));
    return true;
  }

  global.EscalaAniversario = {
    people, me, setMe, mePerson, parseBirthday, formatBirthday, longBirthday,
    birthdaysToday, firstName, homeNote, celebrate, identity
  };
})(window);
