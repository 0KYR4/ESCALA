(async function () {
  "use strict";

  const S = window.EscalaBriefing;
  const esc = S.esc;
  const {
    OPCOES_FASES, temFases, renderDropdown, renderPorteFields, renderCaracteristicas,
    renderChoiceCards, renderSegmented, equipmentCount, renderEquipmentControls,
    renderEquipList, renderSystemPoints
  } = window.EscalaFormControls;
  const drafts = window.EscalaDrafts;
  const offline = document.documentElement.hasAttribute("data-offline");
  let submitMessage = "";
  let submitFailed = false;
  let sending = false;
  let saveOrder = 0;
  let saveFailed = false;
  let draftKey = "free";
  let invitation = "";
  let cepRequest = 0;
  let keyInputError = "";
  let activeCandidate = null;

  const BUILTIN_KEYS = {
    "ESC-DEMO": {
      chave: "ESC-DEMO",
      proprietario: "Construtora Exemplo",
      empreendimento: "Residencial Parque Horizonte",
      cidadeUf: "Ribeirão Preto / SP"
    }
  };

  async function resolveInvite(value) {
    const raw = value.trim();
    if (Object.hasOwn(BUILTIN_KEYS, raw.toUpperCase())) return BUILTIN_KEYS[raw.toUpperCase()];
    const link = new URL(raw, location.origin);
    const code = new URLSearchParams(link.hash.slice(1)).get("convite") || link.searchParams.get("k") || raw;
    if (/^ESC-\d{4}-\d+$/i.test(code)) return { chave: code.toUpperCase(), manual: true };
    const decoded = S.decodeKeyPayload(code);
    if (decoded) return { ...decoded, legacyCode: code };
    if (offline) throw new Error("Solicite à equipe o link do servidor para abrir um convite.");
    if (code.length < 32) throw new Error("Cole o link completo ou o código de convite recebido da equipe.");
    const project = await escalaRequest("invite", "POST", { token: code });
    return { ...project, token: code };
  }

  function scope(project) {
    if (project?.token) return "invite:" + project.token;
    if (project?.chave) return "key:" + project.chave;
    return project ? "legacy:" + JSON.stringify(project) : "free";
  }

  const STEPS = [
    { id: "obra", short: "Obra", label: "Obra e Localização" },
    { id: "voltagem", short: "Tensão", label: "Tensão e Diretrizes" },
    { id: "unidades", short: "Unidades", label: "Unidades" },
    { id: "comum", short: "Área Comum", label: "Área Comum e Sistemas" },
    { id: "revisao", short: "Revisão", label: "Revisão e Envio" }
  ];

  const {
    COMMON_EQUIPMENT_CATALOG, KIND_LOJA, unitKindsForTipo, unitCatalog,
    areaUnidadeTexto, summarizeEquipments, summaryChips
  } = window.EscalaEquipment;

  function normalizeUnitKinds() {
    const kinds = unitKindsForTipo(state.obra.tipoConstrucao);
    state.unidades.forEach(function (u) {
      if (kinds.indexOf(u.kind) === -1) u.kind = kinds[0];
    });
  }

  function step3Texts(tipo) {
    if (tipo === "Condomínio de Casas") return { title: "Configure as casas.", label: "Casas", vdi: "na casa" };
    if (tipo === "Condomínio de Prédios") return { title: "Configure os apartamentos.", label: "Apartamentos", vdi: "no apartamento" };
    if (tipo === "Misto (Residencial + Comercial)") return { title: "Configure os apartamentos e as lojas.", label: "Apartamentos e lojas", vdi: "na unidade" };
    if (tipo === "Comercial") return { title: "Configure as lojas e salas.", label: "Lojas e salas", vdi: "na loja / sala" };
    return { title: "Configure os apartamentos ou casas.", label: "Unidades", vdi: "na unidade" };
  }

  function createUnitType(index) {
    return {
      name: "Tipo " + index,
      kind: "Apartamento",
      qty: "",
      area: "",
      areaLote: "",
      equipments: {},
      systems: {
        central: "Não",
        tv: { infra: "Seca", rooms: "" },
        telefone: { infra: "Seca", rooms: "" },
        internet: { infra: "Seca", rooms: "" },
        usb: { infra: "Não existe", rooms: "" }
      }
    };
  }

  function createDefaultState() {
    return {
      screen: "welcome",
      step: 0,
      activeUnitIndex: 0,
      unitFilterOnlyActive: false,
      commonFilterOnlyActive: false,
      acesso: {
        chave: "",
        confirmado: false,
        origemLink: ""
      },
      obra: {
        proprietario: "",
        empreendimento: "",
        tipoConstrucao: "",
        arquitetura: [],
        padrao: "Médio",
        responsavel: "",
        responsavelTelefone: "",
        responsavelEmail: "",
        cep: "",
        cidadeUf: "",
        endereco: "",
        numTorres: "",
        numPavimentos: "",
        numLotes: "",
        numCasas: "",
        pavimentosCasa: "",
        numSubsolos: "",
        elevadoresPorTorre: "",
        pavimentosComerciais: "",
        numLojas: "",
        usoComercial: "",
        areaConstruida: "",
        viarioInterno: "",
        iluminacaoViario: "",
        edificioGaragem: "",
        vagasGaragem: "",
        matricula: "",
        elevadoresZoneados: "",
        zoneamentoElevadores: "",
        pavEdificioGaragem: "",
        anexos: "",
        anexosDescricao: "",
        faseado: "",
        fasesDetalhes: "",
        kmz: null
      },
      voltagem: {
        cidadeTensao: "",
        cidadeTensaoOrigem: "",
        cidadeTensaoOutra: "",
        concessionaria: "",
        concessionariaOrigem: "",
        preferenciaCliente: "Misto (220 V + 127 V)",
        confirmacaoEconomica: "",
        justificativaCliente: ""
      },
      unidades: [createUnitType(1)],
      comum: {
        nome: "",
        equipments: {},
        medicaoBusway: "Não",
        medicaoGas: "Não",
        cftvProjeto: "Não",
        cftvPreverPontos: "Sim",
        cftvAmbientes: "",
        gerador: "Não",
        geradorLocal: "",
        geradorCargas: "",
        dafee: "Não",
        tomadasHall: "127 V",
        tomadasImplantacao: "127 V",
        alarmePerimetral: "Não",
        garagemAcionamento: "Sensor de presença",
        garagemOutro: "",
        sistemas: {
          tv: { infra: "Seca", rooms: "" },
          internet: { infra: "Seca", rooms: "" },
          interfone: { infra: "Seca", rooms: "" },
          usb: { infra: "Não existe", rooms: "" }
        },
        portariaFacial: "Não",
        portariaBiometria: "Não",
        anexosLista: [],
        portariaTipo: "Guarita com porteiro",
        portoesAcionamento: "Motor com controle / tag",
        controleAcesso: "Não",
        estacionamentoCancela: "Não",
        spdaAterramento: "Ferragens da fundação",
        spdaDescidas: "Ferro embutido na estrutura",
        fotovoltaico: "Não"
      },
      observacoesFinais: ""
    };
  }

  async function loadState() {
    try {
      const parsed = await drafts.read(draftKey);
      if (!parsed) return createDefaultState();
      const base = createDefaultState();
      return {
        ...base,
        ...parsed,
        acesso: { ...base.acesso, ...(parsed.acesso || {}) },
        obra: { ...base.obra, ...(parsed.obra || {}) },
        voltagem: { ...base.voltagem, ...(parsed.voltagem || {}) },
        comum: {
          ...base.comum,
          ...(parsed.comum || {}),
          sistemas: { ...base.comum.sistemas, ...((parsed.comum && parsed.comum.sistemas) || {}) }
        },
        unidades: Array.isArray(parsed.unidades) && parsed.unidades.length ? parsed.unidades : base.unidades
      };
    } catch {
      saveFailed = true;
      return createDefaultState();
    }
  }

  const url = new URL(location.href);
  window.addEventListener("hashchange", () => location.reload());
  const inviteCode = new URLSearchParams(url.hash.slice(1)).get("convite") || url.searchParams.get("k");
  if (inviteCode) {
    try {
      activeCandidate = await resolveInvite(inviteCode);
      invitation = activeCandidate.token || "";
      draftKey = scope(activeCandidate);
    } catch (error) {
      keyInputError = error.message;
    }
  }
  let state = inviteCode && !activeCandidate ? createDefaultState() : await loadState();
  let voltageConfirmationResponse = state.voltagem.confirmacaoEconomica;
  function normalizeDraft() {
    if (state.obra.faseado === "Não") state.obra.faseado = "1 fase";
    if (state.obra.faseado === "Sim") state.obra.faseado = "";
    if (/condom/i.test(state.obra.iluminacaoViario || "")) state.obra.iluminacaoViario = "Ornamental";
    if (/prefeitura/i.test(state.obra.iluminacaoViario || "")) state.obra.iluminacaoViario = "Pública";
    prepararAnexos();
    state.obra.tipoConstrucao = S.normalizaTipo(state.obra.tipoConstrucao);
    if (state.voltagem.cidadeTensao === "Outra / A confirmar") state.voltagem.cidadeTensao = "";
    if (!state.voltagem.cidadeTensaoOrigem && state.voltagem.cidadeTensao === "127 / 220 V") state.voltagem.cidadeTensaoOrigem = "sugestao";
  }
  normalizeDraft();

  // Sugestão de tensão e concessionária pela cidade (core/tensao.js). Só preenche o que
  // está vazio ou que veio de uma sugestão anterior; o que a pessoa escolheu fica.
  function sugestaoTensao() {
    return window.EscalaTensao ? window.EscalaTensao.sugerir(state.obra.cidadeUf) : null;
  }

  function aplicarSugestaoTensao() {
    const v = state.voltagem;
    const sug = sugestaoTensao();
    if (!sug) return null;
    // Tensão conhecida pela cidade/estado: fica definida, o cliente não troca.
    if (sug.tensao) {
      v.cidadeTensao = sug.tensao;
      v.cidadeTensaoOrigem = "sugestao";
    } else if (v.cidadeTensaoOrigem === "sugestao") {
      v.cidadeTensao = "";
    }
    if (sug.distribuidora && (!v.concessionaria || v.concessionariaOrigem === "sugestao")) {
      v.concessionaria = sug.distribuidora;
      v.concessionariaOrigem = "sugestao";
    } else if (!sug.distribuidora && v.concessionariaOrigem === "sugestao") {
      v.concessionaria = "";
    }
    return sug;
  }

  // Etapa 1: tudo obrigatório, exceto o CEP.
  let showStep1Errors = false;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function step1Missing() {
    const o = state.obra;
    const checks = [
      ["fTipo", o.tipoConstrucao],
      ["fProp", o.proprietario],
      ["fEmp", o.empreendimento],
      ["fResp", o.responsavel],
      ["fRespTel", o.responsavelTelefone],
      ["fRespEmail", EMAIL_RE.test(String(o.responsavelEmail || "").trim()) ? "ok" : ""],
      ["fCid", o.cidadeUf],
      ["fEnd", o.endereco],
    ];
    S.porteFields(o).forEach(function (f) {
      if (f.type === "toggle") return;
      checks.push(["fp_" + f.key, o[f.key]]);
    });
    checks.push(["fp_faseado", OPCOES_FASES.indexOf(o.faseado) !== -1 ? "ok" : ""]);
    if (temFases(o.faseado)) checks.push(["fFases", o.fasesDetalhes]);
    checks.push(["kmzDropzone", o.kmz ? "ok" : ""]);
    checks.push(["arqDropzone", arquivosArq().length ? "ok" : ""]);
    return checks
      .filter(function (c) { return !String(c[1] || "").trim(); })
      .map(function (c) { return c[0]; });
  }

  function markStep1Errors() {
    if (!showStep1Errors || state.step !== 0 || state.screen !== "form") return;
    const missing = step1Missing();
    if (!missing.length) {
      showStep1Errors = false;
      return;
    }
    markMissing(missing);
  }

  function markMissing(missing) {
    missing.forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add("is-invalid");
      const host = el.closest(".field") || el.parentElement;
      if (host && !host.querySelector(".field-error")) {
        const msg = document.createElement("span");
        msg.className = "field-error";
        msg.textContent = id === "fRespEmail" && String(state.obra.responsavelEmail || "").trim()
          ? "Informe um e-mail válido."
          : id === "fTipo"
          ? "Escolha o tipo de construção."
          : el.classList.contains("seg-wrap") || el.matches("[data-dd]")
          ? "Escolha uma opção."
          : id === "kmzDropzone"
          ? "Anexe o arquivo KMZ ou KML."
          : id === "arqDropzone"
          ? "Anexe pelo menos um arquivo de arquitetura."
          : id === "fAreaComumNome"
          ? "Dê um nome à área comum."
          : /^anx\d+Nome$/.test(id)
          ? "Dê um nome ao anexo."
          : "Campo obrigatório.";
        host.appendChild(msg);
      }
      el.addEventListener("input", function () {
        el.classList.remove("is-invalid");
        const m = host && host.querySelector(".field-error");
        if (m) m.remove();
      }, { once: true });
    });
  }

  // Etapa 4: a área principal e cada anexo precisam de nome.
  let showStep4Errors = false;

  function commonAreaName() {
    return String(state.comum.nome || "").trim();
  }

  function step4Missing() {
    const lista = Array.isArray(state.comum.anexosLista) ? state.comum.anexosLista : [];
    const missing = lista
      .map(function (a, i) { return String(a.nome || "").trim() ? null : "anx" + i + "Nome"; })
      .filter(Boolean);
    if (!commonAreaName()) missing.unshift("fAreaComumNome");
    return missing;
  }

  function markStep4Errors() {
    if (!showStep4Errors || state.step !== 3 || state.screen !== "form") return;
    const missing = step4Missing();
    if (!missing.length) {
      showStep4Errors = false;
      return;
    }
    markMissing(missing);
  }

  function requireStep4() {
    const [missing] = step4Missing();
    if (!missing) return true;
    showStep4Errors = true;
    state.screen = "form";
    state.step = 3;
    state.activeAreaIndex = missing === "fAreaComumNome" ? 0 : Number(missing.replace(/\D/g, "")) + 1;
    persist(true);
    render();
    const first = document.querySelector(".is-invalid");
    if (first) {
      first.scrollIntoView({ behavior: window.EscalaMotion.reduced() ? "instant" : "smooth", block: "center" });
      if (first.tagName === "INPUT" || first.tagName === "TEXTAREA") first.focus({ preventScroll: true });
    }
    return false;
  }

  function requireStep1() {
    if (!step1Missing().length) return true;
    showStep1Errors = true;
    state.screen = "form";
    state.step = 0;
    persist(true);
    render();
    const first = document.querySelector(".is-invalid");
    if (first) {
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      if (first.tagName === "INPUT" || first.tagName === "TEXTAREA") first.focus({ preventScroll: true });
    }
    return false;
  }
  let cepLookupStatus = "";

  const mount = document.getElementById("stepMount");
  const progressFill = document.getElementById("progressFill");
  const stepPills = document.getElementById("stepPills");
  const actionBar = document.getElementById("actionBar");
  const brandHome = document.getElementById("brandHome");
  const btnPrev = document.getElementById("btnPrev");
  const btnNext = document.getElementById("btnNext");
  const btnReset = document.getElementById("btnReset");
  const saveIndicator = document.getElementById("saveIndicator");
  function showSaveProblem() {
    saveIndicator.textContent = "Falha ao salvar o rascunho. Baixe o JSON na revisão.";
    saveIndicator.classList.add("save-error");
  }
  if (saveFailed) showSaveProblem();
  else if (state.reselectFiles) saveIndicator.textContent = "Selecione novamente os arquivos do rascunho antigo.";

  function playSplash(force) {
    if (window.EscalaSplash) window.EscalaSplash.play(force);
  }

  async function persist(silent) {
    const order = ++saveOrder;
    if (!silent) {
      submitMessage = "";
      mount.querySelector(".submit-banner")?.remove();
      saveIndicator.textContent = "Salvando rascunho…";
    }
    try {
      await drafts.write(draftKey, state);
      if (order === saveOrder) {
        saveIndicator.classList.remove("save-error");
        if (state.reselectFiles && (!state.obra.kmz || !arquivosArq().length)) {
          saveIndicator.textContent = "Selecione novamente os arquivos do rascunho antigo.";
          saveIndicator.classList.add("save-error");
        } else {
          saveIndicator.textContent = "Rascunho salvo";
        }
      }
    } catch {
      if (order === saveOrder) showSaveProblem();
    }
  }

  async function startProject(project) {
    cepRequest++;
    cepLookupStatus = keyInputError = submitMessage = "";
    showStep1Errors = showStep4Errors = false;
    const next = scope(project);
    if (next !== draftKey || (inviteCode && !project)) {
      draftKey = next;
      state = await loadState();
      normalizeDraft();
      voltageConfirmationResponse = state.voltagem.confirmacaoEconomica;
    }
    invitation = project?.token || "";
    if (project) {
      for (const field of ["proprietario", "empreendimento", "cidadeUf"]) {
        if (!state.obra[field] && project[field]) state.obra[field] = project[field];
      }
    }
    state.acesso = { chave: project?.chave || "", confirmado: Boolean(invitation) };
    state.screen = "form";
    state.step = 0;
    const address = new URL(location.pathname, location.origin);
    if (invitation) address.hash = "convite=" + encodeURIComponent(invitation);
    else if (project) address.searchParams.set("k", project.legacyCode || project.chave);
    history.replaceState(null, "", address);
    persist();
    render();
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1).replace(".", ",") + " KB";
    return (bytes / 1048576).toFixed(2).replace(".", ",") + " MB";
  }

  function formatCep(v) {
    const d = String(v || "").replace(/\D/g, "").slice(0, 8);
    if (d.length > 5) return d.slice(0, 5) + "-" + d.slice(5);
    return d;
  }

  async function lookupCep(cepDigits) {
    const request = ++cepRequest;
    const previousAddress = state.obra.endereco;
    if (previousAddress === state.obra.enderecoSugerido) {
      state.obra.endereco = "";
      document.getElementById("fEnd").value = "";
    }
    cepLookupStatus = "Buscando CEP...";
    const statusEl = document.getElementById("cepStatus");
    if (statusEl) statusEl.textContent = cepLookupStatus;
    try {
      const res = await fetch("https://viacep.com.br/ws/" + cepDigits + "/json/");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (request !== cepRequest) return;
      if (data.erro) {
        cepLookupStatus = "CEP não localizado — preencha manualmente.";
      } else {
        state.obra.cidadeUf = [data.localidade, data.uf].filter(Boolean).join(" / ");
        const streetParts = [data.logradouro, data.bairro].filter(Boolean).join(" — ");
        if (streetParts && !state.obra.endereco) {
          state.obra.endereco = streetParts;
          state.obra.enderecoSugerido = streetParts;
        }
        cepLookupStatus = "Cidade preenchida automaticamente.";
        persist();
        render();
        return;
      }
    } catch (_) {
      if (request !== cepRequest) return;
      cepLookupStatus = "Consulta automática indisponível — preencha manualmente.";
    }
    const el = document.getElementById("cepStatus");
    if (el) el.textContent = cepLookupStatus;
  }

  function renderStep1() {
    const o = state.obra;
    return (
      '<div class="step-header">' +
      '<span class="eyebrow">Etapa 01 de 05 · Obra e Localização</span>' +
      '<h1 class="step-title">Dados do Empreendimento</h1>' +
      '<p class="step-subtitle">Preencha os dados principais da construção e anexe o arquivo KMZ do terreno.</p>' +
      "</div>" +
      '<section class="form-section">' +
      '<h2 class="section-heading">Identificação</h2>' +
      '<p class="section-desc">Informações básicas do projeto e do responsável pelo briefing.</p>' +
      '<div class="field-grid">' +
      '<div class="field"><label for="fProp">Nome do proprietário / construtora</label><input id="fProp" class="input" type="text" placeholder="Ex.: Construtora Horizonte" value="' +
      esc(o.proprietario) +
      '" data-bind="obra.proprietario" /></div>' +
      '<div class="field"><label for="fEmp">Nome do empreendimento</label><input id="fEmp" class="input" type="text" placeholder="Ex.: Residencial Parque Sul" value="' +
      esc(o.empreendimento) +
      '" data-bind="obra.empreendimento" /></div>' +
      '<div class="field field-full"><span class="field-label">Padrão do empreendimento</span>' +
      renderChoiceCards(
        [
          { value: "Econômico", label: "Econômico" },
          { value: "Médio", label: "Médio" },
          { value: "Alto", label: "Alto" }
        ],
        o.padrao,
        "obra.padrao",
        "choice-grid"
      ) +
      "</div>" +
      '<div class="field"><label for="fResp">Responsável pelo projeto</label><input id="fResp" class="input" type="text" autocomplete="name" placeholder="Nome completo" value="' +
      esc(o.responsavel) +
      '" data-bind="obra.responsavel" /></div>' +
      '<div class="field"><label for="fRespTel">Contato</label><input id="fRespTel" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" value="' +
      esc(o.responsavelTelefone) +
      '" data-bind="obra.responsavelTelefone" /></div>' +
      '<div class="field field-full"><label for="fRespEmail">E-mail</label><input id="fRespEmail" class="input" type="email" inputmode="email" autocomplete="email" placeholder="nome@empresa.com.br" value="' +
      esc(o.responsavelEmail) +
      '" data-bind="obra.responsavelEmail" /></div>' +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section id="workConstruction" class="section-heading" tabindex="-1">Dados da Construção</h2>' +
      '<p class="section-desc">Dados que ajudam a dimensionar a entrada de energia, concessionária e prazos.</p>' +
      '<div class="field-grid">' +
      '<div class="field field-full"><span class="field-label" id="fTipoLabel">Tipo de construção</span>' +
      renderDropdown(
        "fTipo",
        S.TIPOS_CONSTRUCAO,
        o.tipoConstrucao,
        "obra.tipoConstrucao",
        "Selecione o tipo de construção",
        "fTipoLabel"
      ) +
      "</div>" +
      '<div class="field"><label for="fCep">CEP <span class="cep-status" id="cepStatus">' +
      esc(cepLookupStatus) +
      '</span><span class="field-hint field-hint-end">opcional</span></label><input id="fCep" class="input" type="text" inputmode="numeric" maxlength="9" placeholder="00000-000" value="' +
      esc(o.cep) +
      '" data-cep="true" /></div>' +
      '<div class="field"><label for="fCid">Cidade / Estado</label><input id="fCid" class="input" type="text" placeholder="Ex.: Ribeirão Preto / SP" value="' +
      esc(o.cidadeUf) +
      '" data-bind="obra.cidadeUf" /></div>' +
      '<div class="field field-full"><label for="fEnd">Endereço completo da obra</label><input id="fEnd" class="input" type="text" placeholder="Rua, número, bairro ou loteamento" value="' +
      esc(o.endereco) +
      '" data-bind="obra.endereco" /></div>' +
      renderPorteFields(o) +
      renderCaracteristicas(o) +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section id="workLocation" class="section-heading" tabindex="-1">Localização Geográfica (Arquivo KMZ)</h2>' +
      '<p class="section-desc">Anexe o arquivo KMZ ou KML do Google Earth com a implantação ou perímetro do terreno.</p>' +
      (o.kmz
        ? '<div class="file-attached">' +
          '<div class="file-meta">' +
          '<span class="file-check" aria-hidden="true">✓</span>' +
          '<div><div class="file-name">' +
          esc(o.kmz.name) +
          '</div><div class="file-size">' +
          esc(formatBytes(o.kmz.size)) +
          " · Arquivo pronto para envio</div></div>" +
          "</div>" +
          '<button type="button" class="btn-link-danger" id="btnRemoveKmz">Remover</button>' +
          "</div>"
        : '<div class="dropzone" id="kmzDropzone">' +
          '<input type="file" id="kmzInput" accept=".kmz,.kml" />' +
          '<div class="dropzone-icon" aria-hidden="true">⌖</div>' +
          '<div class="dropzone-title">Arraste o arquivo .KMZ aqui ou clique para selecionar</div>' +
          '<div class="dropzone-sub">Formatos aceitos: .kmz ou .kml (Google Earth)</div>' +
          "</div>") +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section id="workArchitecture" class="section-heading" tabindex="-1">Projeto de Arquitetura</h2>' +
      '<p class="section-desc">Anexe pelo menos um arquivo de arquitetura. O limite da ficha é de 30 arquivos e 100 MB no total.</p>' +
      (arquivosArq().length
        ? '<div class="file-list">' +
          arquivosArq()
            .map(function (f, i) {
              return (
                '<div class="file-attached">' +
                '<div class="file-meta">' +
                '<span class="file-check" aria-hidden="true">✓</span>' +
                '<div><div class="file-name">' + esc(f.name) + '</div><div class="file-size">' + esc(formatBytes(f.size)) + "</div></div>" +
                "</div>" +
                '<button type="button" class="btn-link-danger" data-arq-remove="' + i + '">Remover</button>' +
                "</div>"
              );
            })
            .join("") +
          "</div>"
        : "") +
      '<div class="dropzone' + (arquivosArq().length ? " dropzone-compact" : "") + '" id="arqDropzone">' +
      '<input type="file" id="arqInput" multiple accept=".pdf,.dwg,.dxf,.rvt,.ifc,.zip,.jpg,.jpeg,.png" />' +
      '<div class="dropzone-icon" aria-hidden="true">+</div>' +
      '<div class="dropzone-title">' + (arquivosArq().length ? "Adicionar mais arquivos" : "Arraste os arquivos de arquitetura aqui ou clique para selecionar") + "</div>" +
      '<div class="dropzone-sub">PDF, DWG, DXF, RVT, IFC, ZIP ou imagens</div>' +
      "</div>" +
      "</section>"
    );
  }

  function arquivosArq() {
    if (!Array.isArray(state.obra.arquitetura)) state.obra.arquitetura = [];
    return state.obra.arquitetura;
  }

  const TENSAO_DESC = {
    "127 / 220 V": "Padrão bifásico/trifásico comum (ex.: SP, RJ, MG)",
    "220 / 380 V": "Rede com 220 V entre fase e neutro"
  };

  // Tensão já conhecida: mostra fixa, sem opção de troca.
  function renderTensaoDefinida(sug) {
    return (
      '<div class="tensao-definida">' +
      '<span class="tensao-sugestao-kicker">Definida pela cidade · ' + esc(sug.cidade + " / " + sug.uf) + (sug.nivel === "estado" ? " (padrão do estado)" : "") + "</span>" +
      '<strong class="tensao-definida-valor">' + esc(sug.tensao) + "</strong>" +
      '<span class="choice-desc">' + esc(TENSAO_DESC[sug.tensao] || "") + "</span>" +
      (sug.nota ? '<span class="tensao-sugestao-nota">' + esc(sug.nota) + "</span>" : "") +
      "</div>"
    );
  }

  function renderSugestaoTensao(sug) {
    if (!String(state.obra.cidadeUf || "").trim()) {
      return '<p class="tensao-sugestao is-vazia">Preencha a cidade na Etapa 1 para sugerirmos a tensão e a concessionária.</p>';
    }
    if (!sug) return "";
    const onde = sug.cidade + " / " + sug.uf;
    const partes = [];
    partes.push(sug.tensao ? "Tensão <strong>" + esc(sug.tensao) + "</strong>" : "A tensão varia " + (sug.nivel === "cidade" ? "nesta cidade" : "neste estado") + ": escolha abaixo");
    if (sug.distribuidora) partes.push("concessionária <strong>" + esc(sug.distribuidora) + "</strong>");
    return (
      '<div class="tensao-sugestao">' +
      '<span class="tensao-sugestao-kicker">Sugestão para ' + esc(onde) + (sug.nivel === "estado" ? " (pelo estado)" : "") + "</span>" +
      "<p>" + partes.join(" · ") + ".</p>" +
      (sug.nota ? '<p class="tensao-sugestao-nota">' + esc(sug.nota) + "</p>" : "") +
      '<p class="tensao-sugestao-nota">Confira com a concessionária antes de confirmar.</p>' +
      "</div>"
    );
  }

  function renderStep2() {
    const sug = aplicarSugestaoTensao();
    const v = state.voltagem;
    const showConfirmation = v.preferenciaCliente === "220 V" && voltageConfirmationResponse !== "Manter 220 V";
    return (
      '<div class="step-header">' +
      '<span class="eyebrow">Etapa 02 de 05 · Tensão e Diretrizes</span>' +
      '<h1 class="step-title">Defina a tensão do projeto.</h1>' +
      '<p class="step-subtitle">Informe a tensão da rede na cidade e escolha a configuração de tomadas e iluminação da obra.</p>' +
      "</div>" +
      '<section class="form-section">' +
      '<h2 class="section-heading">Tensão principal da cidade</h2>' +
      '<p class="section-desc">Qual é a tensão padrão fornecida pela concessionária local?</p>' +
      (sug && sug.tensao
        ? renderTensaoDefinida(sug)
        : renderSugestaoTensao(sug) +
          renderChoiceCards(
            [
              { value: "127 / 220 V", label: "127 / 220 V", desc: TENSAO_DESC["127 / 220 V"] },
              { value: "220 / 380 V", label: "220 / 380 V", desc: TENSAO_DESC["220 / 380 V"] }
            ],
            v.cidadeTensao,
            "voltagem.cidadeTensao",
            "choice-grid two-col"
          )) +
      '<div class="field" style="margin-top:16px"><label for="fConc">Concessionária de energia</label>' +
      '<input id="fConc" class="input" type="text" list="fConcLista" placeholder="Ex.: CPFL Paulista" value="' + esc(v.concessionaria) + '" data-bind="voltagem.concessionaria" />' +
      (sug && sug.distribuidorasDoEstado && sug.distribuidorasDoEstado.length > 1
        ? '<datalist id="fConcLista">' +
          sug.distribuidorasDoEstado.map(function (d) { return '<option value="' + esc(d) + '"></option>'; }).join("") +
          "</datalist>"
        : "") +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section id="voltagePreferenceHeading" class="section-heading" tabindex="-1">Preferência de tensão no empreendimento</h2>' +
      '<p class="section-desc">Escolha o perfil que melhor atende ao padrão construtivo e aos equipamentos previstos.</p>' +
      renderChoiceCards(
        [
          {
            value: "127 V",
            label: "Prioridade em 127 V",
            desc: "Alternativa mais em conta para iluminação e tomadas de uso geral.",
            badge: "Mais econômico na base"
          },
          {
            value: "220 V",
            label: "Prioridade em 220 V",
            desc: "Tomadas e iluminação em 220 V. Indicado quando há mais equipamentos de maior potência (ar-condicionado, chuveiro, cooktop, lava e seca).",
            badge: "Mais equipamentos",
            controls: "voltageConfirmation",
            expanded: showConfirmation
          },
          {
            value: "Misto (220 V + 127 V)",
            label: "Misto: Tomadas 220 V + Iluminação 127 V",
            desc: "Combina circuitos mais econômicos na iluminação com melhor eficiência nos pontos de força.",
            badge: "Recomendação da Escala"
          }
        ],
        v.preferenciaCliente,
        "voltagem.preferenciaCliente",
        "choice-stack"
      ) +
      "</section>" +
      '<div id="voltageConfirmation" class="voltage-disclosure"' + (showConfirmation ? "" : " inert") + '><div class="voltage-disclosure-body">' +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" id="voltageConfirmationHeading" class="section-heading">Confirmação da Diretriz Técnica</h2>' +
      '<div class="editorial-callout">' +
      '<div class="callout-kicker">Recomendação Escala Engenharia</div>' +
      '<p class="callout-quote">Você selecionou tomadas e iluminação em 220 V. A Escala recomenda manter as tomadas em <strong>220 V</strong> e usar <strong>127 V</strong> na iluminação. Você quer adotar essa configuração?</p>' +
      "</div>" +
      renderChoiceCards(
        [
          {
            value: "Sim",
            label: "Sim",
            desc: "Adotar tomadas em 220 V e iluminação em 127 V."
          },
          {
            value: "Manter 220 V",
            label: "Não",
            desc: "Voltar às opções de tensão."
          }
        ],
        voltageConfirmationResponse,
        "voltagem.confirmacaoEconomica",
        "choice-grid two-col"
      ) +
      "</section></div></div>"
    );
  }

  function renderStep3() {
    normalizeUnitKinds();
    const idx = Math.min(state.activeUnitIndex, state.unidades.length - 1);
    state.activeUnitIndex = idx;
    const unit = state.unidades[idx];
    const kinds = unitKindsForTipo(state.obra.tipoConstrucao);
    const texts = step3Texts(state.obra.tipoConstrucao);
    const catalog = unitCatalog(unit.kind);
    const isLoja = unit.kind === KIND_LOJA;

    return (
      '<div class="step-header">' +
      '<span class="eyebrow">Etapa 03 de 05 · ' + esc(texts.label) + "</span>" +
      '<h1 class="step-title">' + esc(texts.title) + "</h1>" +
      '<p class="step-subtitle">Ative somente os equipamentos que existirão neste tipo de unidade. Itens críticos já sinalizam impacto na entrada de energia.</p>' +
      "</div>" +
      '<div class="type-bar">' +
      '<div class="type-tabs">' +
      state.unidades
        .map(function (u, i) {
          return (
            '<button type="button" class="type-tab' +
            (i === idx ? " active" : "") +
            '" data-unit-tab="' +
            i +
            '">' +
            esc(u.name) +
            "</button>"
          );
        })
        .join("") +
      "</div>" +
      '<div style="display:flex;gap:8px;align-items:center">' +
      (state.unidades.length > 1
        ? '<button type="button" class="btn-link-danger" id="btnRemoveUnit">Excluir ' + esc(unit.name) + "</button>"
        : "") +
      '<button type="button" class="btn-secondary-sm" id="btnAddUnit">+ Adicionar Tipo</button>' +
      "</div>" +
      "</div>" +
      '<section class="form-section" style="border-top:0;padding-top:0;margin-top:0">' +
      '<div class="field-grid">' +
      (function () {
        const isCasa = unit.kind === "Casa";
        const campos = [];
        if (kinds.length > 1) {
          campos.push('<span class="field-label">Modalidade</span>' + renderSegmented(kinds, unit.kind, "unit.kind", true));
        }
        campos.push('<label for="uName">Identificação da variação</label><input id="uName" class="input" type="text" value="' + esc(unit.name) + '" data-unit-prop="name" />');
        campos.push('<label for="uQty">Quantidade de unidades</label><input id="uQty" class="input" type="number" min="0" placeholder="Ex.: 64" value="' + esc(unit.qty) + '" data-unit-prop="qty" />');
        campos.push(
          '<label for="uArea">' + (isLoja ? "Área da loja / sala (m²)" : isCasa ? "Área construída (m²)" : "Área privativa (m²)") + "</label>" +
          '<input id="uArea" class="input" type="number" min="0" step="0.01" placeholder="' + (isCasa ? "Ex.: 180" : "Ex.: 72,5") + '" value="' + esc(unit.area) + '" data-unit-prop="area" />'
        );
        if (isCasa) {
          campos.push('<label for="uLote">Área do lote (m²)</label><input id="uLote" class="input" type="number" min="0" step="0.01" placeholder="Ex.: 360" value="' + esc(unit.areaLote) + '" data-unit-prop="areaLote" />');
        }
        // Número ímpar de campos: o primeiro ocupa a linha toda, para não sobrar vão.
        return campos
          .map(function (c, i) {
            return '<div class="field' + (i === 0 && campos.length % 2 ? " field-full" : "") + '">' + c + "</div>";
          })
          .join("");
      })() +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">Equipamentos Previstos (' +
      esc(unit.name) +
      ")</h2>" +
      renderEquipmentControls(catalog, unit.equipments, "unit", state.unitFilterOnlyActive) +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">Pontos de Sistemas (' +
      esc(unit.name) +
      ")</h2>" +
      '<p class="section-desc">Defina a central de sistemas e os ambientes para TV, telefone, internet e USB.</p>' +
      '<div class="field" style="margin-bottom:14px"><span class="field-label">Haverá central de sistemas (quadro VDI) ' + esc(isLoja ? "na loja / sala" : texts.vdi) + '?</span>' +
      renderSegmented(["Não", "Sim"], unit.systems.central, "unit.systems.central", true) +
      "</div>" +
      renderSystemPoints(
        [
          { key: "tv", label: "Pontos de TV", data: unit.systems.tv, placeholder: "Ex.: Sala e suítes" },
          { key: "telefone", label: "Pontos de Telefone", data: unit.systems.telefone, placeholder: "Ex.: Hall / sala" },
          { key: "internet", label: "Pontos de Internet", data: unit.systems.internet, placeholder: "Ex.: Sala, home office e dormitórios" },
          { key: "usb", label: "Tomadas USB", data: unit.systems.usb, placeholder: "Ex.: Cabeceiras dos quartos" }
        ],
        "unit"
      ) +
      "</section>"
    );
  }

  function novoSistemasComum() {
    return JSON.parse(JSON.stringify(createDefaultState().comum.sistemas));
  }

  function novoAnexo() {
    return { tipo: "", nome: "", pavimentos: "", dentro: "", equipments: {}, sistemas: novoSistemasComum() };
  }

  function temAnexos() {
    return Array.isArray(state.comum.anexosLista) && state.comum.anexosLista.length > 0;
  }

  function prepararAnexos() {
    const c = state.comum;
    if (!Array.isArray(c.anexosLista)) c.anexosLista = [];
    // Rascunhos antigos marcavam anexos na Etapa 1: vira o primeiro anexo, uma vez só.
    if (state.obra.anexos === "Sim" && !c.anexosLista.length) {
      const a = novoAnexo();
      if (String(state.obra.anexosDescricao || "").trim()) a.dentro = state.obra.anexosDescricao;
      c.anexosLista.push(a);
    }
    state.obra.anexos = "";
    c.anexosLista.forEach(function (a) {
      if (!a.equipments) a.equipments = {};
      if (!a.sistemas) a.sistemas = novoSistemasComum();
    });
    const max = temAnexos() ? c.anexosLista.length : 0;
    state.activeAreaIndex = Math.min(Math.max(Number(state.activeAreaIndex) || 0, 0), max);
  }

  // Área ativa na Etapa 4: 0 = áreas comuns; 1..n = anexos.
  function areaAtiva() {
    const i = temAnexos() ? Number(state.activeAreaIndex) || 0 : 0;
    return i > 0 ? state.comum.anexosLista[i - 1] || state.comum : state.comum;
  }

  function nomeAnexo(a, i) {
    return String(a.nome || "").trim() || "Anexo " + (i + 1);
  }

  function renderCommonAreaName(showHint = false) {
    return '<div class="field common-area-name"><label for="fAreaComumNome">Nome da área comum</label>' +
      '<input id="fAreaComumNome" class="input" type="text" placeholder="Ex.: Térreo e lazer" required' +
      (showHint ? ' aria-describedby="commonAreaNameHint"' : "") + ' value="' + esc(commonAreaName()) + '" />' +
      (showHint ? '<span class="field-hint" id="commonAreaNameHint">Escolha um nome que a equipe reconheça na ficha do empreendimento.</span>' : "") +
      "</div>";
  }

  function renderAnexoCampos(a, i) {
    const id = "anx" + i;
    const base = "comum.anexosLista." + i + ".";
    return (
      '<div class="field-grid">' +
      '<div class="field field-full"><span class="field-label" id="' + id + 'TipoLabel">Tipo</span>' +
      renderDropdown(id + "Tipo", S.TIPOS_ANEXO, a.tipo, base + "tipo", "Selecione o tipo de anexo", id + "TipoLabel") +
      "</div>" +
      '<div class="field"><label for="' + id + 'Nome">Nome</label><input id="' + id + 'Nome" class="input" type="text" placeholder="Ex.: Clube central" value="' + esc(a.nome) + '" data-bind="' + base + 'nome" data-anexo-nome /></div>' +
      '<div class="field"><label for="' + id + 'Pav">Pavimentos</label><input id="' + id + 'Pav" class="input" type="number" inputmode="numeric" min="1" placeholder="Ex.: 1" value="' + esc(a.pavimentos) + '" data-bind="' + base + 'pavimentos" /></div>' +
      '<div class="field field-full"><label for="' + id + 'Dentro">Ambientes do anexo</label><textarea id="' + id + 'Dentro" class="textarea" placeholder="Ex.: salão de festas, cozinha, sauna, academia, vestiários" data-bind="' + base + 'dentro">' + esc(a.dentro) + "</textarea></div>" +
      "</div>"
    );
  }

  function renderAreaAtiva() {
    const anexos = temAnexos();
    const idx = anexos ? state.activeAreaIndex : 0;
    const alvo = areaAtiva();
    const lista = state.comum.anexosLista;
    const anexo = idx > 0 ? lista[idx - 1] : null;

    const tabs =
      '<div class="type-bar">' +
        '<div class="type-tabs">' +
        '<button type="button" class="type-tab' + (idx === 0 ? " active" : "") + '" data-area-tab="0" data-common-name>' +
        esc(commonAreaName()) + "</button>" +
        lista
          .map(function (a, i) {
            return '<button type="button" class="type-tab' + (idx === i + 1 ? " active" : "") + '" data-area-tab="' + (i + 1) + '">' + esc(nomeAnexo(a, i)) + "</button>";
          })
          .join("") +
        "</div>" +
        '<div style="display:flex;gap:8px;align-items:center">' +
        (anexo
          ? '<button type="button" class="btn-link-danger" data-anexo-remove="' + (idx - 1) + '">Excluir ' + esc(nomeAnexo(anexo, idx - 1)) + "</button>"
          : "") +
        '<button type="button" class="btn-secondary-sm" id="btnAddAnexo">+ Adicionar anexo</button>' +
        "</div>" +
        "</div>";

    const intro = anexo
      ? '<section class="form-section" style="border-top:0;padding-top:0;margin-top:0">' +
        '<h2 class="section-heading">Dados do anexo</h2>' +
        renderAnexoCampos(anexo, idx - 1) +
        "</section>"
      : renderCommonAreaName() + (anexos
      ? '<p class="section-desc area-note">Equipamentos e pontos das áreas comuns fora dos anexos: térreo, lazer das torres, praças e playground. Cada anexo tem a sua aba.</p>'
      : '<p class="section-desc area-note">Tem clube, guarita, área técnica ou outro prédio de apoio? Use “+ Adicionar anexo” para cadastrar cada um com seus equipamentos.</p>');

    const onde = anexo ? esc(nomeAnexo(anexo, idx - 1))
      : '<span data-common-name>' + esc(commonAreaName()) + '</span>';
    return (
      tabs +
      intro +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">Equipamentos · ' + onde + "</h2>" +
      renderEquipmentControls(COMMON_EQUIPMENT_CATALOG, alvo.equipments, "common", state.commonFilterOnlyActive) +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">Pontos de Sistemas · ' + onde + "</h2>" +
      renderSystemPoints(
        [
          { key: "tv", label: "Pontos de TV", data: alvo.sistemas.tv, placeholder: anexo ? "Ex.: Salão, academia" : "Ex.: Salão de festas, academia" },
          { key: "internet", label: "Pontos de Internet", data: alvo.sistemas.internet, placeholder: anexo ? "Ex.: Salão, coworking" : "Ex.: Portaria, coworking, lazer" },
          { key: "interfone", label: "Pontos de Interfone", data: alvo.sistemas.interfone, placeholder: anexo ? "Ex.: Entrada, cozinha" : "Ex.: Guarita, acessos, lazer" },
          { key: "usb", label: "Tomada USB", data: alvo.sistemas.usb, placeholder: anexo ? "Ex.: Lounge" : "Ex.: Coworking, lounge" }
        ],
        "common"
      ) +
      "</section>"
    );
  }

  function renderStep4() {
    prepararAnexos();
    const c = state.comum;
    const perfil = S.areaComumPerfil(state.obra);

    const named = Boolean(commonAreaName());
    const header = '<div class="step-header">' +
      '<span class="eyebrow">Etapa 04 de 05 · Área Comum e Sistemas</span>' +
      '<h1 class="step-title">' + (named ? "Infraestrutura das áreas comuns." : "Nomeie a área comum") + "</h1>" +
      '<p class="step-subtitle">' +
      (named ? "Preencha as áreas comuns e, se houver, cada anexo em sua aba. A infraestrutura geral, abaixo, vale para o empreendimento todo."
        : "Comece pela área principal. Depois, você poderá definir os equipamentos e cadastrar anexos, se houver.") +
      "</p>" +
      "</div>";
    if (!named) {
      return header + '<form id="commonAreaNameForm" class="common-area-name-card" novalidate>' +
        renderCommonAreaName(true) + "</form>";
    }
    return (
      header +
      renderAreaAtiva() +
      '<div class="group-divider"><h2 data-briefing-section tabindex="-1" class="group-heading">Infraestrutura geral</h2><p class="section-desc">Vale para o empreendimento todo, uma vez só.</p></div>' +
      '<section class="form-section">' +
      '<h2 class="section-heading">Medição, Segurança e Energia</h2>' +
      '<div class="field-grid">' +
      '<div class="field"><span class="field-label">Medição eletrônica de energia (Bus-Way)?</span>' +
      renderSegmented(["Não", "Sim"], c.medicaoBusway, "comum.medicaoBusway", true) +
      "</div>" +
      '<div class="field"><span class="field-label">Medição eletrônica de gás/água?</span>' +
      renderSegmented(["Não", "Sim"], c.medicaoGas, "comum.medicaoGas", true) +
      "</div>" +
      '<div class="field"><span class="field-label">Haverá projeto específico de CFTV?</span>' +
      renderSegmented(["Não", "Sim"], c.cftvProjeto, "comum.cftvProjeto", true) +
      "</div>" +
      '<div class="field"><span class="field-label">Alarme perimetral (infraestrutura)?</span>' +
      renderSegmented(["Não", "Sim"], c.alarmePerimetral, "comum.alarmePerimetral", true) +
      "</div>" +
      (c.cftvProjeto === "Não"
        ? '<div class="field field-full disclosure">' +
          '<div class="field"><span class="field-label">Devemos prever pontos de câmera?</span>' +
          renderSegmented(["Sim", "Não"], c.cftvPreverPontos, "comum.cftvPreverPontos", true) +
          "</div>" +
          (c.cftvPreverPontos === "Sim"
            ? '<div class="field"><label for="fCftvAmb">Em quais ambientes prever câmeras?</label><input id="fCftvAmb" class="input" type="text" placeholder="Ex.: Portaria, acessos, garagem, elevadores e lazer" value="' +
              esc(c.cftvAmbientes) +
              '" data-bind="comum.cftvAmbientes" /></div>'
            : "") +
          "</div>"
        : "") +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">' + (perfil.dafee ? "Gerador e Elevadores" : "Gerador") + "</h2>" +
      '<div class="field-grid">' +
      '<div class="field"><span class="field-label">Haverá grupo gerador?</span>' +
      renderSegmented(["Não", "Sim"], c.gerador, "comum.gerador", true) +
      "</div>" +
      (perfil.dafee
        ? '<div class="field"><span class="field-label">Sistema DAFEE nos elevadores?</span>' +
          renderSegmented(["Não", "Sim"], c.dafee, "comum.dafee", true) +
          "</div>"
        : "") +
      (c.gerador === "Sim"
        ? '<div class="field field-full disclosure">' +
          '<div class="field"><label for="fGerLoc">Localização prevista do gerador</label><input id="fGerLoc" class="input" type="text" placeholder="Ex.: Subsolo 1, área técnica externa" value="' +
          esc(c.geradorLocal) +
          '" data-bind="comum.geradorLocal" /></div>' +
          '<div class="field"><label for="fGerCargas">Quais cargas serão atendidas pelo gerador?</label><textarea id="fGerCargas" class="textarea" placeholder="Ex.: Elevadores, bombas, portões, iluminação de emergência e portaria">' +
          esc(c.geradorCargas) +
          "</textarea></div>" +
          "</div>"
        : "") +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">' +
      (perfil.casas ? "Tomadas, Portaria e Portões" : perfil.comercial ? "Tomadas, Garagem e Acessos" : "Tomadas, Garagem e Portaria") +
      "</h2>" +
      '<div class="field-grid">' +
      (perfil.hall
        ? '<div class="field"><span class="field-label">' + (perfil.comercial ? "Tomadas dos halls e corredores" : "Tomadas do hall dos andares") + "</span>" +
          renderSegmented(["127 V", "220 V", "As duas"], c.tomadasHall, "comum.tomadasHall", true) +
          "</div>"
        : "") +
      '<div class="field' + (perfil.hall ? "" : " field-full") + '"><span class="field-label">Tomadas da implantação</span>' +
      renderSegmented(["127 V", "220 V", "As duas"], c.tomadasImplantacao, "comum.tomadasImplantacao", true) +
      "</div>" +
      (perfil.garagem
        ? '<div class="field field-full"><span class="field-label">' +
          (perfil.casas ? "Estacionamento coletivo — acionamento das luminárias" : "Garagem coberta — acionamento das luminárias") +
          "</span>" +
          renderSegmented(["Sensor de presença", "Botoeira no quadro", "Outro"], c.garagemAcionamento, "comum.garagemAcionamento", true) +
          (c.garagemAcionamento === "Outro"
            ? '<input class="input" style="margin-top:8px" type="text" placeholder="Descreva a forma de acionamento" value="' +
              esc(c.garagemOutro) +
              '" data-bind="comum.garagemOutro" />'
            : "") +
          "</div>"
        : "") +
      (perfil.guarita
        ? '<div class="field field-full"><span class="field-label">Portaria / guarita</span>' +
          renderSegmented(["Guarita com porteiro", "Portaria remota", "Sem portaria"], c.portariaTipo, "comum.portariaTipo", true) +
          "</div>" +
          '<div class="field field-full"><span class="field-label">Acionamento dos portões</span>' +
          renderSegmented(["Motor com controle / tag", "Manual"], c.portoesAcionamento, "comum.portoesAcionamento", true) +
          "</div>"
        : "") +
      (perfil.portariaResidencial
        ? '<div class="field"><span class="field-label">Portaria · Reconhecimento facial</span>' +
          renderSegmented(["Não", "Sim"], c.portariaFacial, "comum.portariaFacial", true) +
          "</div>" +
          '<div class="field"><span class="field-label">Portaria · Biometria</span>' +
          renderSegmented(["Não", "Sim"], c.portariaBiometria, "comum.portariaBiometria", true) +
          "</div>"
        : "") +
      (perfil.acessoComercial
        ? '<div class="field field-full"><span class="field-label">Controle de acesso</span>' +
          renderSegmented(["Não", "Catracas", "Leitor nas portas"], c.controleAcesso, "comum.controleAcesso", true) +
          "</div>" +
          '<div class="field field-full"><span class="field-label">Estacionamento com cancela automática?</span>' +
          renderSegmented(["Não", "Sim"], c.estacionamentoCancela, "comum.estacionamentoCancela", true) +
          "</div>"
        : "") +
      "</div>" +
      "</section>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">SPDA e Energia Limpa</h2>' +
      '<div class="field-grid">' +
      '<div class="field field-full"><span class="field-label">Aterramento do SPDA</span>' +
      renderSegmented(["Ferragens da fundação", "Malha"], c.spdaAterramento, "comum.spdaAterramento", true) +
      "</div>" +
      '<div class="field field-full"><span class="field-label">Descidas do SPDA</span>' +
      renderSegmented(["Ferro embutido na estrutura", "Fita de alumínio aparente"], c.spdaDescidas, "comum.spdaDescidas", true) +
      "</div>" +
      '<div class="field field-full"><span class="field-label">Previsão de sistema fotovoltaico</span>' +
      renderSegmented(["Não", "Sim"], c.fotovoltaico, "comum.fotovoltaico", true) +
      "</div>" +
      "</div>" +
      "</section>"
    );
  }

  function renderWelcome() {
    const candidate = activeCandidate;
    const actionBlock = candidate
      ? '<div class="confirm-card">' +
        '<div class="confirm-card-head">' +
        '<span class="confirm-kicker">Confirmação do Empreendimento</span>' +
        (candidate.chave ? '<span class="key-pill">' + esc(candidate.chave) + "</span>" : "") +
        "</div>" +
        '<div class="confirm-card-body">' +
        '<div class="summary-item"><span class="summary-k">Construtora / Proprietário</span><span class="summary-v">' +
        esc(candidate.proprietario || "A preencher") +
        "</span></div>" +
        '<div class="summary-item"><span class="summary-k">Empreendimento</span><span class="summary-v">' +
        esc(candidate.empreendimento || "A preencher") +
        "</span></div>" +
        (candidate.cidadeUf
          ? '<div class="summary-item full"><span class="summary-k">Cidade / Estado</span><span class="summary-v">' +
            esc(candidate.cidadeUf) +
            "</span></div>"
          : "") +
        "</div>" +
        (candidate.manual || candidate.legacyCode ? '<p>A equipe conferirá a chave antes de vincular a ficha à obra.</p>' : "") +
        '<div class="confirm-actions">' +
        '<button type="button" class="btn-primary" id="btnConfirmProject">Confirmar empreendimento e começar</button>' +
        '<button type="button" class="text-link-subtle" id="btnSwitchKey">Não é este empreendimento? Trocar chave</button>' +
        "</div>" +
        "</div>"
      : '<div class="key-entry-card">' +
        '<label class="field-label" for="inputProjectKey">Convite do empreendimento</label>' +
        '<div class="key-entry-row">' +
        '<input id="inputProjectKey" class="input" type="text" placeholder="Cole o link ou o código do convite" />' +
        '<button type="button" class="btn-primary" id="btnValidateKey">Continuar</button>' +
        "</div>" +
        (keyInputError ? '<p class="key-error">' + esc(keyInputError) + "</p>" : "") +
        '<div style="margin-top:14px">' +
        '<button type="button" class="text-link-subtle" id="btnStartFree">Continuar sem chave (preenchimento livre) →</button>' +
        "</div>" +
        "</div>";

    return (
      '<div class="welcome-shell">' +
      '<span class="eyebrow">Escala Engenharia · Projetos Elétricos</span>' +
      '<h1 class="welcome-title">Ficha Briefing</h1>' +
      '<p class="welcome-lead">Em cerca de 5 minutos, reunimos os dados da obra e as diretrizes de instalações elétricas para iniciar o projeto!</p>' +
      '<div class="welcome-steps">' +
      '<div class="welcome-row"><span class="welcome-num">01</span><div><div class="welcome-row-title">Obra e Localização</div><div class="welcome-row-desc">Torres, número de pavimentos, faseamento, endereço e arquivo .KMZ do terreno.</div></div></div>' +
      '<div class="welcome-row"><span class="welcome-num">02</span><div><div class="welcome-row-title">Diretrizes de Tensão</div><div class="welcome-row-desc">Tensão cultural da cidade e confirmação da solução mais econômica para iluminação e tomadas.</div></div></div>' +
      '<div class="welcome-row"><span class="welcome-num">03</span><div><div class="welcome-row-title">Equipamentos e Sistemas</div><div class="welcome-row-desc">Equipamentos das unidades habitacionais e áreas comuns.</div></div></div>' +
      "</div>" +
      (offline ? '<p class="admin-sub">Modo offline. Baixe o JSON na revisão e encaminhe o arquivo à equipe.</p>' : "") +
      actionBlock +
      "</div>"
    );
  }

  function renderStep5() {
    const o = state.obra;
    const v = state.voltagem;
    const c = state.comum;
    const commonList = summarizeEquipments(COMMON_EQUIPMENT_CATALOG, c.equipments);
    const anexosRev = c.anexosLista || [];
    return (
      '<div class="step-header">' +
      '<span class="eyebrow">Etapa 05 de 05 · Revisão Final</span>' +
      '<h1 class="step-title">Revise antes de enviar.</h1>' +
      '<p class="step-subtitle">Confira todas as definições do empreendimento. Você pode voltar a qualquer etapa ou exportar o resumo em PDF.</p>' +
      "</div>" +
      '<div class="summary-block">' +
      '<div class="summary-head"><h2 class="summary-title">01 · Obra e Localização</h2><button type="button" class="btn-edit-link" data-jump="0">Editar</button></div>' +
      '<div class="summary-grid">' +
      '<div class="summary-item"><span class="summary-k">Chave do empreendimento</span><span class="summary-v">' + esc(state.acesso.chave || "Preenchimento livre") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Proprietário / Construtora</span><span class="summary-v">' + esc(o.proprietario || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Empreendimento</span><span class="summary-v">' + esc(o.empreendimento || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Tipo de construção</span><span class="summary-v">' + esc(o.tipoConstrucao || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Padrão</span><span class="summary-v">' + esc(o.padrao) + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Responsável</span><span class="summary-v">' + esc(o.responsavel || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Contato / E-mail</span><span class="summary-v">' + esc([o.responsavelTelefone, o.responsavelEmail].filter(Boolean).join(" · ") || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Cidade / CEP</span><span class="summary-v">' + esc([o.cidadeUf, o.cep].filter(Boolean).join(" · ") || "Não informado") + "</span></div>" +
      S.porteResumo(o)
        .map(function (r) {
          return '<div class="summary-item"><span class="summary-k">' + esc(r[0]) + '</span><span class="summary-v">' + esc(r[1]) + "</span></div>";
        })
        .join("") +
      '<div class="summary-item full"><span class="summary-k">Endereço</span><span class="summary-v">' + esc(o.endereco || "Não informado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Projeto faseado</span><span class="summary-v">' + esc((o.faseado || "Não informado") + (temFases(o.faseado) && o.fasesDetalhes ? " — " + o.fasesDetalhes : "")) + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Arquivo KMZ / KML</span><span class="summary-v">' + esc(o.kmz ? o.kmz.name + " (" + formatBytes(o.kmz.size) + ")" : "Não anexado") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Arquitetura</span><span class="summary-v">' +
      esc(arquivosArq().length ? arquivosArq().map(function (f) { return f.name; }).join(", ") : "Nenhum arquivo anexado") +
      "</span></div>" +
      "</div>" +
      "</div>" +
      '<div class="summary-block">' +
      '<div class="summary-head"><h2 data-briefing-section tabindex="-1" class="summary-title">02 · Tensão e Diretrizes</h2><button type="button" class="btn-edit-link" data-jump="1">Editar</button></div>' +
      '<div class="summary-grid">' +
      '<div class="summary-item"><span class="summary-k">Tensão principal da cidade</span><span class="summary-v">' + esc(v.cidadeTensao || "Não informada") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Concessionária</span><span class="summary-v">' + esc(v.concessionaria || "Não informada") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Preferência informada</span><span class="summary-v">' + esc(v.preferenciaCliente || "Não informada") + "</span></div>" +
      (v.preferenciaCliente === "220 V"
        ? '<div class="summary-item full"><span class="summary-k">Configuração escolhida</span><span class="summary-v">' +
      esc(S.configuracaoTensaoResumo(v)) +
      "</span></div>"
        : "") +
      "</div>" +
      "</div>" +
      '<div class="summary-block">' +
      '<div class="summary-head"><h2 data-briefing-section tabindex="-1" class="summary-title">03 · ' + esc(step3Texts(state.obra.tipoConstrucao).label) + '</h2><button type="button" class="btn-edit-link" data-jump="2">Editar</button></div>' +
      state.unidades
        .map(function (u) {
          const list = summarizeEquipments(unitCatalog(u.kind), u.equipments);
          return (
            '<div style="margin-bottom:16px">' +
            '<div class="summary-v" style="font-weight:600;margin-bottom:6px">' +
            esc(u.name) +
            " · " +
            esc(u.kind) +
            " · " +
            esc(u.qty || "0") +
            " unid. · " +
            esc(areaUnidadeTexto(u)) +
            "</div>" +
            summaryChips(list) +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      '<div class="summary-block">' +
      '<div class="summary-head"><h2 data-briefing-section tabindex="-1" class="summary-title">04 · Área Comum e Sistemas</h2><button type="button" class="btn-edit-link" data-jump="3">Editar</button></div>' +
      '<div class="summary-grid">' +
      S.areaComumResumo(o, c)
        .map(function (r) {
          return '<div class="summary-item"><span class="summary-k">' + esc(r[0]) + '</span><span class="summary-v">' + esc(r[1]) + "</span></div>";
        })
        .join("") +
      "</div>" +
      (anexosRev.length
        ? '<div style="margin-top:16px"><div class="summary-v" style="font-weight:600;margin-bottom:6px">' +
          esc(commonAreaName() || "Áreas comuns") + "</div>" + summaryChips(commonList) + "</div>" +
          anexosRev
            .map(function (a, i) {
              return (
                '<div style="margin-top:16px"><div class="summary-v" style="font-weight:600;margin-bottom:6px">' + esc(nomeAnexo(a, i)) + "</div>" +
                summaryChips(summarizeEquipments(COMMON_EQUIPMENT_CATALOG, a.equipments || {})) +
                "</div>"
              );
            })
            .join("")
        : commonList.length
        ? '<div style="margin-top:12px">' + summaryChips(commonList) + "</div>"
        : "") +
      "</div>" +
      '<section class="form-section">' +
      '<h2 data-briefing-section tabindex="-1" class="section-heading">Observações e envio</h2>' +
      '<div class="field"><label for="fObsFinal">Observações adicionais para a equipe da Escala Engenharia</label><textarea id="fObsFinal" class="textarea" placeholder="Algum detalhe construtivo, prazo de entrega ou preferência não listada acima?">' +
      esc(state.observacoesFinais) +
      "</textarea></div>" +
      '<div class="export-actions">' +
      (offline ? '<p>Baixe o JSON com os anexos e encaminhe à equipe.</p>'
        : '<button type="button" class="btn-primary" id="btnSubmitBriefing">Enviar Briefing para a Escala</button>') +
      '<button type="button" class="btn-secondary" id="btnPrintPdf">Imprimir / Salvar PDF</button>' +
      '<button type="button" class="btn-secondary" id="btnDownloadJson">Baixar JSON</button>' +
      "</div>" +
      (submitMessage
        ? '<div role="status" class="submit-banner' + (submitFailed ? ' submit-error' : '') + '">' + esc(submitMessage) + '</div>'
        : "") +
      "</section>"
    );
  }

  function renderHeader() {
    if (state.screen === "welcome") {
      progressFill.style.width = "8%";
      stepPills.innerHTML = "";
      stepPills.style.display = "none";
      if (actionBar) actionBar.style.display = "none";
      return;
    }

    stepPills.style.display = "flex";
    if (actionBar) actionBar.style.display = "block";

    const pct = ((state.step + 1) / STEPS.length) * 100;
    progressFill.style.width = pct + "%";

    stepPills.innerHTML = STEPS.map(function (st, i) {
      const active = i === state.step;
      const cls = active ? "step-pill active" : i < state.step ? "step-pill done" : "step-pill";
      const current = active ? ' aria-current="step"' : "";
      const number = String(i + 1).padStart(2, "0");
      return '<button type="button" class="' + cls + '" data-step-pill="' + i + '"' + current + '>' +
        '<span class="step-pill-index">' + number + '</span> <span>' + esc(st.short) + '</span></button>';
    }).join("");

    btnPrev.disabled = state.step === 0;
    btnNext.style.display = "inline-flex";
  }

  function setNested(path, value) {
    const parts = path.split(".");
    let ref = state;
    for (let i = 0; i < parts.length - 1; i++) {
      ref = ref[parts[i]];
    }
    ref[parts[parts.length - 1]] = value;
  }

  let cancelSectionScroll;
  let subsectionAnimation;

  function animateBriefingContent(element, distance) {
    return window.EscalaMotion.enter(element, {
      distance,
      duration: distance ? 420 : 160,
      opacity: distance ? 0.12 : 0.84
    });
  }

  function briefingScrollOffset() {
    const header = document.querySelector(".site-header");
    return (header ? header.getBoundingClientRect().height : 0) + 20;
  }

  function scrollToBriefingSection(heading, disclosure, shouldOpen) {
    if (cancelSectionScroll) cancelSectionScroll();
    if (disclosure) {
      disclosure.classList.toggle("hold-open", !shouldOpen);
      disclosure.inert = !shouldOpen;
      const trigger = mount.querySelector('[aria-controls="' + disclosure.id + '"]');
      if (trigger) trigger.setAttribute("aria-expanded", String(shouldOpen));
    }

    const interruption = new AbortController();
    let frame;
    function finish() {
      cancelAnimationFrame(frame);
      interruption.abort();
      if (disclosure) disclosure.classList.remove("hold-open");
      cancelSectionScroll = null;
    }
    function arrive() {
      finish();
      if (heading && !disclosure) {
        heading.focus({ preventScroll: true });
        if (subsectionAnimation) subsectionAnimation.cancel();
        subsectionAnimation = animateBriefingContent(heading.closest(".form-section, .summary-block, .group-divider"), 0);
      }
    }
    cancelSectionScroll = finish;

    const start = window.scrollY;
    const currentHeight = disclosure ? disclosure.getBoundingClientRect().height : 0;
    const finalHeight = shouldOpen ? disclosure.firstElementChild.scrollHeight : 0;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight + finalHeight - currentHeight;
    const target = heading ? start + heading.getBoundingClientRect().top - briefingScrollOffset() : maxScroll;
    const end = Math.max(0, Math.min(maxScroll, target));
    const distance = Math.abs(end - start);
    if (distance < 1) {
      arrive();
      return;
    }

    const listenerOptions = { capture: true, passive: true, signal: interruption.signal };
    window.addEventListener("wheel", finish, listenerOptions);
    window.addEventListener("touchmove", finish, listenerOptions);
    window.addEventListener("pointerdown", finish, listenerOptions);
    window.addEventListener("keydown", function (event) {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab"].includes(event.key)) finish();
    }, listenerOptions);

    const duration = Math.min(560, 360 + distance * 0.32);
    let startedAt;
    function animateScroll(now) {
      if (heading && (!heading.isConnected || heading.closest("[inert]"))) {
        finish();
        return;
      }
      if (startedAt === undefined) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = progress * progress * progress * (10 + progress * (-15 + 6 * progress));
      window.scrollTo({ top: start + (end - start) * eased, behavior: "instant" });
      if (progress < 1) frame = requestAnimationFrame(animateScroll);
      else arrive();
    }
    frame = requestAnimationFrame(animateScroll);
  }

  const pendingEquipmentRemoval = new WeakMap();

  function removeFilteredEquipment(row, catalog, equipment, scope) {
    const animations = row.getAnimations({ subtree: true });
    const completion = Promise.allSettled(animations.map(function (animation) { return animation.finished; }));
    pendingEquipmentRemoval.set(row, completion);
    completion.then(function () {
      if (!row.isConnected || pendingEquipmentRemoval.get(row) !== completion) return;
      pendingEquipmentRemoval.delete(row);
      const list = row.parentElement;
      const section = list.closest(".form-section");
      const restoreFocus = row.contains(document.activeElement);
      row.remove();
      if (!list.firstElementChild) list.outerHTML = renderEquipList(catalog, equipment, scope, true);
      if (restoreFocus) {
        const target = list.querySelector(".equip-row.active [data-equip-toggle]") ||
          section.querySelector(".equip-toolbar [data-seg].active");
        target?.focus({ preventScroll: true });
      }
    });
  }

  function equipmentContext(scope) {
    if (scope === "common") {
      return { catalog: COMMON_EQUIPMENT_CATALOG, equipment: areaAtiva().equipments, filter: "commonFilterOnlyActive" };
    }
    const unit = state.unidades[state.activeUnitIndex];
    return { catalog: unitCatalog(unit.kind), equipment: unit.equipments, filter: "unitFilterOnlyActive" };
  }

  function setEquipmentFilter(button, scope) {
    const group = button.parentElement;
    const motion = window.EscalaMotion;
    const previous = motion.segmentPosition(group);
    const { catalog, equipment, filter } = equipmentContext(scope);
    state[filter] = button.dataset.value === "Apenas marcados";
    persist();
    group.querySelectorAll("[data-seg]").forEach(function (option) {
      option.classList.toggle("active", option === button);
      option.setAttribute("aria-pressed", String(option === button));
    });
    motion.slideSegment(group, previous);
    const results = group.closest(".form-section").querySelector(".equip-results");
    results.innerHTML = renderEquipList(catalog, equipment, scope, state[filter]);
    if (!motion.reduced()) motion.enter(results, { duration: 220, opacity: 0.5 });
  }

  function updateEquipmentField(el) {
    const { equipment } = equipmentContext(el.dataset.scope);
    const id = el.dataset.id;
    if (!equipment[id]) equipment[id] = { enabled: true, qty: "1", model: "-", obs: "" };
    equipment[id][el.dataset.equipField] = el.value;
    persist();
  }

  mount.addEventListener("input", function (event) {
    if (event.target.matches("input[data-equip-field], textarea[data-equip-field]")) {
      updateEquipmentField(event.target);
    }
  });

  mount.addEventListener("change", function (event) {
    const el = event.target;
    if (el.matches("select[data-equip-field]")) updateEquipmentField(el);
    if (!el.matches("[data-equip-toggle]")) return;
    const scope = el.dataset.equipToggle;
    const id = el.dataset.id;
    const { catalog, equipment, filter } = equipmentContext(scope);
    if (!equipment[id]) {
      const spec = catalog.find(function (item) { return item.id === id; });
      equipment[id] = { enabled: el.checked, qty: "1", model: spec?.models[0] || "-", obs: "" };
    } else {
      equipment[id].enabled = el.checked;
    }
    persist();
    const row = el.closest(".equip-row");
    pendingEquipmentRemoval.delete(row);
    row.classList.toggle("active", el.checked);
    row.querySelector(".equip-disclosure").inert = !el.checked;
    row.closest(".form-section").querySelector(".equip-count").textContent = equipmentCount(catalog, equipment);
    if (state[filter] && !el.checked) removeFilteredEquipment(row, catalog, equipment, scope);
  });

  function bindEvents() {
    mount.querySelectorAll("[data-dd]").forEach(function (select) {
      select.addEventListener("change", function () {
        setNested(select.dataset.dd, select.value);
        persist();
        render();
        const nextSelect = document.getElementById(select.id);
        if (nextSelect) nextSelect.focus({ preventScroll: true });
      });
    });

    mount.querySelectorAll("[data-area-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.activeAreaIndex = Number(btn.dataset.areaTab);
        persist();
        render();
      });
    });

    const btnAddAnexo = document.getElementById("btnAddAnexo");
    if (btnAddAnexo) {
      btnAddAnexo.addEventListener("click", function () {
        state.comum.anexosLista.push(novoAnexo());
        state.activeAreaIndex = state.comum.anexosLista.length;
        persist();
        render();
        const el = document.getElementById("anx" + (state.comum.anexosLista.length - 1) + "Nome");
        if (el) el.focus();
      });
    }

    mount.querySelectorAll("[data-anexo-remove]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const i = Number(btn.dataset.anexoRemove);
        const a = state.comum.anexosLista[i];
        const accepted = await window.EscalaDialogs.confirm(
          "Excluir anexo?",
          nomeAnexo(a, i) + " e os equipamentos marcados nele serão removidos.",
          "Excluir anexo"
        );
        if (!accepted) return;
        state.comum.anexosLista.splice(i, 1);
        state.activeAreaIndex = Math.max(0, i);
        persist();
        render();
      });
    });

    mount.querySelectorAll("[data-anexo-nome]").forEach(function (el) {
      el.addEventListener("input", function () {
        const tab = mount.querySelector(".type-tab.active");
        const i = state.activeAreaIndex - 1;
        if (tab && i >= 0) tab.textContent = nomeAnexo({ nome: el.value }, i);
      });
    });

    const areaName = document.getElementById("fAreaComumNome");
    const areaNameForm = document.getElementById("commonAreaNameForm");
    if (areaNameForm) {
      areaNameForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const name = areaName.value.trim();
        if (!name) {
          showStep4Errors = true;
          markStep4Errors();
          areaName.focus();
          return;
        }
        state.comum.nome = name;
        state.activeAreaIndex = 0;
        persist();
        render();
        if (!window.EscalaMotion.reduced()) animateBriefingContent(mount, 0);
        mount.querySelector('[data-area-tab="0"]')?.focus({ preventScroll: true });
      });
    } else if (areaName) {
      areaName.addEventListener("change", function () {
        state.comum.nome = areaName.value.trim();
        if (!commonAreaName()) {
          requireStep4();
          return;
        }
        areaName.value = commonAreaName();
        mount.querySelectorAll("[data-common-name]").forEach(function (label) {
          label.textContent = commonAreaName();
        });
        persist();
      });
    }

    mount.querySelectorAll("[data-bind]").forEach(function (el) {
      el.addEventListener("input", function () {
        if (el.id === "fConc") state.voltagem.concessionariaOrigem = "manual";
        if (el.id === "fCid") {
          cepRequest++;
          cepLookupStatus = "";
          document.getElementById("cepStatus").textContent = "";
        }
        setNested(el.dataset.bind, el.value);
        persist();
      });
    });

    const fFases = document.getElementById("fFases");
    if (fFases) {
      fFases.addEventListener("input", function () {
        state.obra.fasesDetalhes = fFases.value;
        persist();
      });
    }

    const fGerCargas = document.getElementById("fGerCargas");
    if (fGerCargas) {
      fGerCargas.addEventListener("input", function () {
        state.comum.geradorCargas = fGerCargas.value;
        persist();
      });
    }

    const fObsFinal = document.getElementById("fObsFinal");
    if (fObsFinal) {
      fObsFinal.addEventListener("input", function () {
        state.observacoesFinais = fObsFinal.value;
        persist();
      });
    }

    const cepEl = mount.querySelector("[data-cep]");
    if (cepEl) {
      cepEl.addEventListener("input", function () {
        const formatted = formatCep(cepEl.value);
        cepEl.value = formatted;
        state.obra.cep = formatted;
        persist();
        const digits = formatted.replace(/\D/g, "");
        if (digits.length === 8) lookupCep(digits);
        else {
          cepRequest++;
          cepLookupStatus = "";
          document.getElementById("cepStatus").textContent = "";
        }
      });
    }

    mount.querySelectorAll("[data-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const parts = btn.dataset.toggle.split(".");
        const atual = state[parts[0]][parts[1]];
        setNested(btn.dataset.toggle, atual === btn.dataset.on ? btn.dataset.off : btn.dataset.on);
        persist();
        render();
        const again = mount.querySelector('[data-toggle="' + btn.dataset.toggle + '"]');
        if (again) again.focus({ preventScroll: true });
      });
    });

    mount.querySelectorAll("[data-choice]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const { choice, value } = btn.dataset;
        if (choice === "voltagem.cidadeTensao") state.voltagem.cidadeTensaoOrigem = "manual";
        if (choice === "voltagem.preferenciaCliente" && state.voltagem.preferenciaCliente !== value) {
          voltageConfirmationResponse = "";
          state.voltagem.confirmacaoEconomica = "";
        }
        setNested(choice, value);
        const clearPreference = choice === "voltagem.confirmacaoEconomica" && value === "Manter 220 V";
        if (clearPreference) {
          state.voltagem.preferenciaCliente = "";
          state.voltagem.confirmacaoEconomica = "";
          const selectedPreference = mount.querySelector('[data-choice="voltagem.preferenciaCliente"][aria-pressed="true"]');
          if (selectedPreference) {
            selectedPreference.classList.remove("selected");
            selectedPreference.setAttribute("aria-pressed", "false");
          }
        }
        persist();
        if (choice === "voltagem.preferenciaCliente" || choice === "voltagem.confirmacaoEconomica") {
          mount.querySelectorAll('[data-choice="' + choice + '"]').forEach(function (card) {
            const selected = card === btn;
            card.classList.toggle("selected", selected);
            card.setAttribute("aria-pressed", String(selected));
          });
          const disclosure = mount.querySelector("#voltageConfirmation");
          if (choice === "voltagem.preferenciaCliente") {
            const shouldOpen = value === "220 V";
            if (disclosure.inert === shouldOpen) {
              if (shouldOpen) {
                voltageConfirmationResponse = "";
                disclosure.querySelectorAll("[data-choice]").forEach(function (card) {
                  card.classList.remove("selected");
                  card.setAttribute("aria-pressed", "false");
                });
              }
              const destination = shouldOpen ? "#voltageConfirmationHeading" : "#voltagePreferenceHeading";
              scrollToBriefingSection(mount.querySelector(destination), disclosure, shouldOpen);
            }
          } else {
            voltageConfirmationResponse = value;
            if (clearPreference) {
              scrollToBriefingSection(mount.querySelector("#voltagePreferenceHeading"), disclosure, false);
            }
          }
          return;
        }
        render();
      });
    });

    mount.querySelectorAll("[data-seg]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.classList.contains("active")) return;
        const key = btn.dataset.seg;
        const val = btn.dataset.value;
        if (key === "ui.unitFilter" || key === "ui.commonFilter") {
          setEquipmentFilter(btn, key === "ui.unitFilter" ? "unit" : "common");
          return;
        }
        const motion = window.EscalaMotion;
        const previous = motion.segmentPosition(btn.parentElement);
        const restoreFocus = document.activeElement === btn;
        if (key === "unit.kind") {
          state.unidades[state.activeUnitIndex].kind = val;
        } else if (key === "unit.systems.central") {
          state.unidades[state.activeUnitIndex].systems.central = val;
        } else if (key.startsWith("unit.infra.")) {
          const sysKey = key.split(".")[2];
          state.unidades[state.activeUnitIndex].systems[sysKey].infra = val;
        } else if (key.startsWith("common.infra.")) {
          const sysKey = key.split(".")[2];
          areaAtiva().sistemas[sysKey].infra = val;
        } else {
          setNested(key, val);
        }
        persist();
        render();
        const group = mount.querySelector('[data-seg="' + CSS.escape(key) + '"]')?.parentElement;
        motion.slideSegment(group, previous);
        if (restoreFocus) group?.querySelector(".active")?.focus({ preventScroll: true });
      });
    });

    function showFileError(error) {
      saveIndicator.classList.add("save-error");
      saveIndicator.textContent = error.message;
    }

    const kmzInput = document.getElementById("kmzInput");
    const dropzone = document.getElementById("kmzDropzone");
    if (kmzInput && dropzone) {
      function handleFile(file) {
        if (!file) return;
        try {
          const kmz = drafts.attachment(file, true);
          drafts.checkFiles({ ...state.obra, kmz });
          state.obra.kmz = kmz;
        } catch (error) {
          showFileError(error);
          return;
        }
        persist();
        render();
      }
      kmzInput.addEventListener("change", function () {
        if (kmzInput.files && kmzInput.files[0]) handleFile(kmzInput.files[0]);
      });
      dropzone.addEventListener("dragover", function (e) {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
      dropzone.addEventListener("dragleave", function () {
        dropzone.classList.remove("dragover");
      });
      dropzone.addEventListener("drop", function (e) {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleFile(e.dataTransfer.files[0]);
        }
      });
    }

    const arqInput = document.getElementById("arqInput");
    const arqDrop = document.getElementById("arqDropzone");
    if (arqInput && arqDrop) {
      function addArq(files) {
        try {
          const selected = Array.from(files, file => drafts.attachment(file, false));
          const arquitetura = arquivosArq().concat(selected);
          drafts.checkFiles({ ...state.obra, arquitetura });
          state.obra.arquitetura = arquitetura;
        } catch (error) {
          showFileError(error);
          return;
        }
        persist();
        render();
      }
      arqInput.addEventListener("change", function () {
        addArq(arqInput.files);
      });
      arqDrop.addEventListener("dragover", function (e) {
        e.preventDefault();
        arqDrop.classList.add("dragover");
      });
      arqDrop.addEventListener("dragleave", function () {
        arqDrop.classList.remove("dragover");
      });
      arqDrop.addEventListener("drop", function (e) {
        e.preventDefault();
        arqDrop.classList.remove("dragover");
        if (e.dataTransfer) addArq(e.dataTransfer.files);
      });
    }

    mount.querySelectorAll("[data-arq-remove]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        arquivosArq().splice(Number(btn.dataset.arqRemove), 1);
        persist();
        render();
      });
    });

    const btnRemoveKmz = document.getElementById("btnRemoveKmz");
    if (btnRemoveKmz) {
      btnRemoveKmz.addEventListener("click", function () {
        state.obra.kmz = null;
        persist();
        render();
      });
    }

    mount.querySelectorAll("[data-unit-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.activeUnitIndex = Number(btn.dataset.unitTab);
        persist();
        render();
      });
    });

    const btnAddUnit = document.getElementById("btnAddUnit");
    if (btnAddUnit) {
      btnAddUnit.addEventListener("click", function () {
        state.unidades.push(createUnitType(state.unidades.length + 1));
        state.activeUnitIndex = state.unidades.length - 1;
        persist();
        render();
      });
    }

    const btnRemoveUnit = document.getElementById("btnRemoveUnit");
    if (btnRemoveUnit) {
      btnRemoveUnit.addEventListener("click", function () {
        if (state.unidades.length <= 1) return;
        state.unidades.splice(state.activeUnitIndex, 1);
        state.activeUnitIndex = Math.max(0, state.activeUnitIndex - 1);
        persist();
        render();
      });
    }

    mount.querySelectorAll("[data-unit-prop]").forEach(function (el) {
      el.addEventListener("input", function () {
        const prop = el.dataset.unitProp;
        state.unidades[state.activeUnitIndex][prop] = el.value;
        persist();
        if (prop === "name") {
          const activeTab = mount.querySelector(".type-tab.active");
          if (activeTab) activeTab.textContent = el.value || "Tipo";
        }
      });
    });

    mount.querySelectorAll("[data-sys-rooms]").forEach(function (el) {
      el.addEventListener("input", function () {
        const parts = el.dataset.sysRooms.split(".");
        if (parts[0] === "unit") {
          state.unidades[state.activeUnitIndex].systems[parts[1]].rooms = el.value;
        } else {
          areaAtiva().sistemas[parts[1]].rooms = el.value;
        }
        persist();
      });
    });

    mount.querySelectorAll("[data-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.step = Number(btn.dataset.jump);
        persist();
        render();
      });
    });

    const btnPrintPdf = document.getElementById("btnPrintPdf");
    if (btnPrintPdf) {
      btnPrintPdf.addEventListener("click", function () {
        window.print();
      });
    }

    const btnConfirmProject = document.getElementById("btnConfirmProject");
    if (btnConfirmProject && activeCandidate) {
      btnConfirmProject.addEventListener("click", () => startProject(activeCandidate));
    }

    const btnSwitchKey = document.getElementById("btnSwitchKey");
    if (btnSwitchKey) {
      btnSwitchKey.addEventListener("click", function () {
        activeCandidate = null;
        keyInputError = "";
        render();
      });
    }

    const inputProjectKey = document.getElementById("inputProjectKey");
    const btnValidateKey = document.getElementById("btnValidateKey");
    async function handleValidateKey() {
      if (!inputProjectKey || btnValidateKey.disabled) return;
      btnValidateKey.disabled = true;
      try {
        if (!inputProjectKey.value.trim()) throw new Error("Informe o convite.");
        activeCandidate = await resolveInvite(inputProjectKey.value);
        keyInputError = "";
      } catch (error) {
        keyInputError = error.message;
      }
      if (inputProjectKey.isConnected) render();
    }
    if (btnValidateKey) {
      btnValidateKey.addEventListener("click", handleValidateKey);
    }
    if (inputProjectKey) {
      inputProjectKey.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          handleValidateKey();
        }
      });
    }

    const btnStartFree = document.getElementById("btnStartFree");
    if (btnStartFree) {
      btnStartFree.addEventListener("click", () => startProject(null));
    }

    const btnReplaySplash = document.getElementById("btnReplaySplash");
    if (btnReplaySplash) {
      btnReplaySplash.addEventListener("click", function () {
        playSplash(true);
      });
    }

    function buildBriefingPayload() {
      return drafts.prepare(state, {
        versaoModelo: "FichaBriefing-EL-V06-Web",
        acesso: state.acesso,
        obra: state.obra,
        voltagem: state.voltagem,
        unidades: state.unidades.map(function (u) {
          const allowed = {};
          unitCatalog(u.kind).forEach(function (item) { allowed[item.id] = true; });
          const equipments = {};
          Object.keys(u.equipments || {}).forEach(function (id) {
            if (allowed[id]) equipments[id] = u.equipments[id];
          });
          return Object.assign({}, u, { equipments: equipments });
        }),
        areaComum: state.comum,
        observacoesFinais: state.observacoesFinais
      });
    }

    async function deliver(download) {
      if (sending || (!download && (!requireStep1() || !requireStep4()))) return;
      sending = true;
      const message = document.getElementById("btnSubmitBriefing");
      if (!download) message.textContent = "Enviando…";
      document.body.inert = true;
      try {
        const payload = buildBriefingPayload();
        await persist(true);
        if (download) {
          await drafts.download(payload);
        } else {
          await drafts.send(payload, invitation);
          submitFailed = false;
          submitMessage = "Briefing e arquivos recebidos pela Escala.";
        }
      } catch (error) {
        submitFailed = true;
        submitMessage = error.message;
      } finally {
        document.body.inert = false;
        sending = false;
        render();
        mount.querySelector(".submit-banner")?.scrollIntoView({ block: "nearest" });
      }
    }

    document.getElementById("btnSubmitBriefing")?.addEventListener("click", () => deliver(false));
    document.getElementById("btnDownloadJson")?.addEventListener("click", () => deliver(true));
  }

  let renderedScreen;
  let renderedStep;
  let stepAnimation;

  function updateReviewContinue() {
    if (state.screen !== "form" || state.step !== STEPS.length - 1) return;
    const hasMore = mount.getBoundingClientRect().bottom > actionBar.getBoundingClientRect().top + 2;
    btnNext.style.display = hasMore ? "inline-flex" : "none";
  }

  window.addEventListener("scroll", updateReviewContinue, { passive: true });
  window.addEventListener("resize", updateReviewContinue);

  function render() {
    if (cancelSectionScroll) cancelSectionScroll();
    if (state.screen === "form" && state.step === STEPS.length - 1 && !commonAreaName()) {
      state.step = 3;
      state.activeAreaIndex = 0;
    }
    const previousScreen = renderedScreen;
    const previousStep = renderedStep;
    renderedScreen = state.screen;
    renderedStep = state.screen === "form" ? state.step : undefined;
    // Mantém a tensão da cidade em dia com a cidade da Etapa 1 (revisão e envio incluídos).
    const antes = state.voltagem.cidadeTensao + "|" + state.voltagem.concessionaria;
    aplicarSugestaoTensao();
    if (state.voltagem.cidadeTensao + "|" + state.voltagem.concessionaria !== antes) persist(true);
    renderHeader();
    if (state.screen === "welcome") {
      mount.innerHTML = renderWelcome();
    } else if (state.step === 0) mount.innerHTML = renderStep1();
    else if (state.step === 1) mount.innerHTML = renderStep2();
    else if (state.step === 2) mount.innerHTML = renderStep3();
    else if (state.step === 3) mount.innerHTML = renderStep4();
    else mount.innerHTML = renderStep5();
    bindEvents();
    markStep1Errors();
    markStep4Errors();
    if (previousScreen && (renderedScreen !== previousScreen || renderedStep !== previousStep)) {
      if (stepAnimation) stepAnimation.cancel();
      if (subsectionAnimation) subsectionAnimation.cancel();
      window.scrollTo({ top: 0, behavior: "instant" });
      const backwards = renderedScreen === "welcome" || renderedStep < previousStep;
      stepAnimation = animateBriefingContent(mount, backwards ? -16 : 16);
    }
    updateReviewContinue();
  }

  if (brandHome) {
    brandHome.addEventListener("click", function (e) {
      e.preventDefault();
      const alreadyHome = state.screen === "welcome";
      state.screen = "welcome";
      persist(true);
      render();
      if (alreadyHome) window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  stepPills.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-step-pill]");
    if (!btn) return;
    const target = Number(btn.dataset.stepPill);
    if (target === STEPS.length - 1 && !commonAreaName()) {
      const areaNameForm = document.getElementById("commonAreaNameForm");
      if (areaNameForm) areaNameForm.requestSubmit();
      else requireStep4();
      return;
    }
    const sameStep = state.screen === "form" && state.step === target;
    state.screen = "form";
    state.step = target;
    persist(true);
    render();
    if (e.detail === 0) stepPills.querySelector('[data-step-pill="' + target + '"]')?.focus({ preventScroll: true });
    if (sameStep) window.scrollTo({ top: 0, behavior: "smooth" });
  });

  btnPrev.addEventListener("click", function () {
    if (state.step > 0) {
      state.step--;
      persist(true);
      render();
    }
  });

  btnNext.addEventListener("click", function () {
    const areaNameForm = document.getElementById("commonAreaNameForm");
    if (areaNameForm) {
      areaNameForm.requestSubmit();
      return;
    }
    const offset = briefingScrollOffset();
    const currentScroll = window.scrollY;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const nextSection = Array.from(mount.querySelectorAll("[data-briefing-section]")).find(function (heading) {
      if (heading.closest("[inert]")) return false;
      const target = currentScroll + heading.getBoundingClientRect().top - offset;
      return Math.min(target, maxScroll) > currentScroll + 2;
    });
    const moreContent = maxScroll > currentScroll + 2 &&
      mount.getBoundingClientRect().bottom > actionBar.getBoundingClientRect().top + 2;
    if (state.step === 0) {
      showStep1Errors = true;
      markStep1Errors();
    }
    if (nextSection || moreContent) {
      scrollToBriefingSection(nextSection || null);
      return;
    }
    if (state.step === 3 && !requireStep4()) return;
    if (state.step < STEPS.length - 1) {
      state.step++;
      persist(true);
      render();
    }
  });

  btnReset.addEventListener("click", async function () {
    const accepted = await window.EscalaDialogs.confirm(
      "Limpar rascunho?",
      "As respostas preenchidas neste rascunho serão apagadas.",
      "Limpar rascunho"
    );
    if (!accepted) return;
    try {
      await drafts.write(draftKey, null);
    } catch {
      showSaveProblem();
      return;
    }
    cepRequest++;
    saveOrder++;
    state = createDefaultState();
    submitMessage = "";
    saveIndicator.textContent = "";
    voltageConfirmationResponse = "";
    cepLookupStatus = "";
    keyInputError = "";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  render();
  playSplash(false);
})().catch(error => {
  document.getElementById("stepMount").textContent = "Falha ao abrir o briefing. Recarregue a página.";
  console.error(error);
});
