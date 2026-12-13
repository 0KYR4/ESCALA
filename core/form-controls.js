(function (global) {
  "use strict";

  const S = global.EscalaBriefing;
  const esc = S.esc;
  // Projeto faseado: 1 fase, 2 fases ou 3 fases ou mais (antes era Sim/Não).
  const OPCOES_FASES = ["1 fase", "2 fases", "3 fases ou mais"];
  function temFases(v) {
    return v === "2 fases" || v === "3 fases ou mais";
  }

  function renderDropdown(id, options, selectedVal, dataKey, placeholder, labelId) {
    const hasSelection = options.includes(selectedVal);
    return (
      '<select class="select" id="' + esc(id) + '" data-dd="' + esc(dataKey) + '" aria-labelledby="' + esc(labelId) + '">' +
      '<option value="" disabled' + (hasSelection ? "" : " selected") + ">" + esc(placeholder) + "</option>" +
      options.map(function (option) {
        return '<option value="' + esc(option) + '"' + (option === selectedVal ? " selected" : "") + ">" + esc(option) + "</option>";
      }).join("") +
      "</select>"
    );
  }

  // part "main": perguntas principais (em pares); part "children": campos que abrem com "Sim",
  // em linha inteira logo abaixo, para não quebrar os pares.
  function renderPorteField(f, o, inCard) {
    const id = "fp_" + f.key;
    const val = o[f.key] == null ? "" : o[f.key];
    const cls = "field" + (f.full || inCard ? " field-full" : "");
    const hint = f.hint ? ' <span class="field-hint">' + esc(f.hint) + "</span>" : "";
    if (f.type === "seg") {
      return (
        '<div class="' + cls + '"><span class="field-label">' + esc(f.label) + hint + "</span>" +
        '<div id="' + id + '" class="seg-wrap">' + renderSegmented(f.options, val, "obra." + f.key, true) + "</div></div>"
      );
    }
    if (f.type === "dd") {
      return (
        '<div class="' + cls + '"><span class="field-label" id="' + id + 'Label">' + esc(f.label) + hint + "</span>" +
        renderDropdown(id, f.options, val, "obra." + f.key, f.placeholder || "Selecione", id + "Label") +
        "</div>"
      );
    }
    const isNum = f.type === "number";
    return (
      '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + hint + "</label>" +
      '<input id="' + id + '" class="input" type="' + (isNum ? "number" : "text") + '"' +
      (isNum ? ' inputmode="numeric" min="' + (f.min == null ? 1 : f.min) + '"' : "") +
      ' placeholder="' + esc(f.placeholder || "") + '" value="' + esc(val) + '" data-bind="obra.' + esc(f.key) + '" /></div>'
    );
  }

  // Campos de porte (sem as características, que ficam nos cartões).
  function renderPorteFields(o) {
    const fields = S.porteFields(o).filter(function (f) {
      return f.type !== "toggle" && f.type !== "cardseg" && !f.child;
    });
    if (!fields.length) {
      return '<div class="field field-full"><p class="field-note">Escolha o tipo de construção para ver os campos de porte da obra.</p></div>';
    }
    return fields
      .map(function (f) {
        return renderPorteField(f, o, false);
      })
      .join("");
  }

  // Características do empreendimento. Dois tipos de cartão:
  // "toggle" se marca e, marcado, abre os campos dele; "cardseg" fica sempre aberto com um seletor.
  function renderCaracteristicas(o) {
    const all = S.porteFields(o);
    const cards = all.filter(function (f) {
      return f.type === "toggle" || f.type === "cardseg";
    });
    if (!cards.length) return "";
    cards.push({ key: "faseado", label: "Projeto faseado", desc: "Em quantas fases a obra será entregue", type: "cardseg", options: OPCOES_FASES });

    function filhos(f) {
      return all
        .filter(function (c) {
          return c.parent === f.key;
        })
        .map(function (c) {
          return renderPorteField(c, o, true);
        })
        .join("");
    }

    function head(f, check) {
      return (
        '<span class="choice-body"><span class="choice-title">' + esc(f.label) + "</span>" +
        '<span class="choice-desc">' + esc(f.desc) + "</span></span>" +
        (check ? '<span class="choice-radio choice-check" aria-hidden="true"></span>' : "")
      );
    }

    return (
      '<div class="field field-full"><span class="field-label">Características do empreendimento</span>' +
      '<div class="feature-list">' +
      cards
        .map(function (f) {
          if (f.type === "cardseg") {
            const val = o[f.key] == null ? "" : o[f.key];
            return (
              '<div class="feature-card is-open">' +
              '<div class="feature-head">' + head(f, false) + "</div>" +
              '<div class="feature-body">' +
              '<div id="fp_' + esc(f.key) + '" class="seg-wrap">' + renderSegmented(f.options, val, "obra." + f.key, true) + "</div>" +
              (f.key === "faseado" && temFases(val)
                ? '<div class="field field-full"><label for="fFases">Descreva o faseamento previsto</label><textarea id="fFases" class="textarea" placeholder="Ex.: Fase 1 entrega Torre A e portaria; Fase 2 entrega Torre B e área de lazer.">' +
                  esc(o.fasesDetalhes) +
                  "</textarea></div>"
                : "") +
              "</div>" +
              "</div>"
            );
          }
          const on = o[f.key] === f.on;
          const panelId = "feature-" + esc(f.key);
          return (
            '<div class="feature-card' + (on ? " selected" : "") + '">' +
            '<button type="button" class="feature-head" aria-expanded="' + on + '" aria-controls="' + panelId + '"' +
            ' data-toggle="obra.' + esc(f.key) + '" data-on="' + esc(f.on) + '" data-off="' + esc(f.off) + '">' +
            head(f, true) +
            "</button>" +
            '<div class="feature-body" id="' + panelId + '"' + (on ? "" : " hidden") + ">" + (on ? filhos(f) : "") + "</div>" +
            "</div>"
          );
        })
        .join("") +
      "</div></div>"
    );
  }

  function renderChoiceCards(options, selectedVal, dataKey, gridClass) {
    return (
      '<div class="' + gridClass + '">' +
      options
        .map(function (opt) {
          const isSel = selectedVal === opt.value;
          return (
            '<button type="button" class="choice-card' +
            (isSel ? " selected" : "") +
            '" data-choice="' +
            esc(dataKey) +
            '" data-value="' +
            esc(opt.value) +
            '" aria-pressed="' + isSel + '"' +
            (opt.controls ? ' aria-controls="' + esc(opt.controls) + '" aria-expanded="' + opt.expanded + '"' : "") + ">" +
            '<span class="choice-body">' +
            '<span class="choice-title">' +
            esc(opt.label) +
            "</span>" +
            (opt.desc ? '<span class="choice-desc">' + esc(opt.desc) + "</span>" : "") +
            (opt.badge ? '<span class="badge-soft">' + esc(opt.badge) + "</span>" : "") +
            "</span>" +
            '<span class="choice-radio" aria-hidden="true"></span>' +
            "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function renderSegmented(options, selectedVal, dataKey, full, label) {
    return (
      '<div class="segmented' +
      (full ? " full" : "") +
      '"' + (label ? ' role="group" aria-label="' + esc(label) + '"' : "") + ">" +
      options
        .map(function (opt) {
          return (
            '<button type="button" class="' +
            (selectedVal === opt ? "active" : "") +
            '" aria-pressed="' + (selectedVal === opt) +
            '" data-seg="' +
            esc(dataKey) +
            '" data-value="' +
            esc(opt) +
            '">' +
            esc(opt) +
            "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function selectedEquipment(catalog, equipment) {
    return catalog.filter(function (item) { return equipment[item.id]?.enabled; });
  }

  function equipmentCount(catalog, equipment) {
    return selectedEquipment(catalog, equipment).length + " selecionado(s) de " + catalog.length;
  }

  function renderEquipmentControls(catalog, equipment, scope, onlyActive) {
    return '<div class="equip-toolbar"><span class="equip-count">' + equipmentCount(catalog, equipment) +
      "</span>" + renderSegmented(["Todos", "Apenas marcados"], onlyActive ? "Apenas marcados" : "Todos",
        "ui." + scope + "Filter", false, "Filtrar equipamentos") + "</div>" +
      '<div class="equip-results">' + renderEquipList(catalog, equipment, scope, onlyActive) + "</div>";
  }

  function renderEquipList(catalog, mapObj, scopePrefix, onlyActive) {
    const visible = onlyActive ? selectedEquipment(catalog, mapObj) : catalog;

    if (!visible.length) {
      return (
        '<div class="disclosure" style="text-align:center;color:var(--ink-muted)">' +
        "Nenhum equipamento marcado ainda neste bloco. Desative o filtro para selecionar." +
        "</div>"
      );
    }

    return (
      '<div class="equip-list">' +
      visible
        .map(function (item) {
          const cur = mapObj[item.id] || { enabled: false, qty: "1", model: item.models[0] || "-", obs: "" };
          const on = Boolean(cur.enabled);
          const detailsId = "equip-details-" + scopePrefix + "-" + item.id;
          const modelField = item.models.length
            ? '<select class="select" aria-label="Modelo / Capacidade de ' + esc(item.name) + '" data-equip-field="model" data-scope="' +
              scopePrefix +
              '" data-id="' +
              item.id +
              '">' +
              item.models
                .map(function (m) {
                  return '<option value="' + esc(m) + '"' + (cur.model === m ? " selected" : "") + ">" + esc(m) + "</option>";
                })
                .join("") +
              "</select>"
            : '<input type="text" class="input" placeholder="Modelo ou potência (opcional)" value="' +
              esc(cur.model === "-" ? "" : cur.model) +
              '" data-equip-field="model" data-scope="' +
              scopePrefix +
              '" data-id="' +
              item.id +
              '" />';

          return (
            '<div class="equip-row' +
            (on ? " active" : "") +
            '">' +
            '<div class="equip-head">' +
            '<div class="equip-info">' +
            '<div class="equip-title-line">' +
            '<span class="equip-name">' +
            esc(item.name) +
            "</span>" +
            (item.voltage !== "-" ? '<span class="equip-voltage">' + esc(item.voltage) + "</span>" : "") +
            (item.impact ? '<span class="impact-pill">Impacta Entrada de Energia</span>' : "") +
            "</div>" +
            (item.note ? '<span class="equip-note">' + esc(item.note) + "</span>" : "") +
            "</div>" +
            '<label class="ios-switch">' +
            '<input type="checkbox" aria-label="' +
            esc(item.name) +
            '" aria-controls="' + detailsId + '" ' +
            (on ? "checked" : "") +
            ' data-equip-toggle="' +
            scopePrefix +
            '" data-id="' +
            item.id +
            '" />' +
            '<span class="ios-slider" aria-hidden="true"></span>' +
            "</label>" +
            "</div>" +
            '<div class="equip-disclosure" id="' + detailsId + '"' + (on ? "" : " inert") + '>' +
            '<div class="equip-disclosure-body"><div class="equip-details">' +
            '<div class="field"><label>Quantidade</label><input type="number" min="1" class="input" value="' +
            esc(cur.qty || "1") +
            '" data-equip-field="qty" data-scope="' +
            scopePrefix +
            '" data-id="' +
            item.id +
            '" /></div>' +
            '<div class="field"><label>Modelo / Capacidade</label>' +
            modelField +
            "</div>" +
            '<div class="field"><label>Tensão</label><input type="text" class="input" value="' +
            esc(item.voltage) +
            '" readonly /></div>' +
            '<div class="field field-obs"><label>Observações do cliente</label><input type="text" class="input" placeholder="Ex.: previsão apenas para suíte master, ou marca definida" value="' +
            esc(cur.obs || "") +
            '" data-equip-field="obs" data-scope="' +
            scopePrefix +
            '" data-id="' +
            item.id +
            '" /></div>' +
            "</div></div></div>" +
            "</div>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function renderSystemPoints(items, scopePrefix) {
    return (
      '<div>' +
      items
        .map(function (it) {
          return (
            '<div class="system-row">' +
            '<div><div class="equip-name">' +
            esc(it.label) +
            '</div><div class="equip-note">Infraestrutura prevista</div></div>' +
            renderSegmented(["Seca", "Cabeada", "Não existe"], it.data.infra, scopePrefix + ".infra." + it.key, false) +
            (it.data.infra !== "Não existe"
              ? '<div class="system-extra field"><label>Ambientes previstos</label><input type="text" class="input" placeholder="' +
                esc(it.placeholder) +
                '" value="' +
                esc(it.data.rooms) +
                '" data-sys-rooms="' +
                scopePrefix +
                "." +
                it.key +
                '" /></div>'
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  global.EscalaFormControls = {
    OPCOES_FASES, temFases, renderDropdown, renderPorteFields, renderCaracteristicas,
    renderChoiceCards, renderSegmented, equipmentCount, renderEquipmentControls,
    renderEquipList, renderSystemPoints
  };
})(window);
