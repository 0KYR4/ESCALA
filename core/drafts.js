(function (global) {
  "use strict";

  const legacyKey = "escala_briefing_eletrico_v1";
  let connection;
  let pending = 0;

  function database() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open("escala-briefings", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("drafts");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return connection;
  }

  async function transaction(mode, operation) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("drafts", mode);
      const request = operation(tx.objectStore("drafts"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  function legacy(key) {
    const previous = JSON.parse(localStorage.getItem(legacyKey) || "null");
    if (!previous) return null;
    const scope = previous.acesso?.chave ? "key:" + previous.acesso.chave : "free";
    return key === scope ? previous : null;
  }

  async function read(key) {
    const saved = await transaction("readonly", store => store.get(key));
    if (saved !== undefined) return saved;
    const previous = legacy(key);
    if (!previous) return null;
    // O formato anterior só guardava metadados. Solicitar os arquivos novamente.
    if (previous.obra?.kmz || previous.obra?.arquitetura?.length) {
      previous.obra.kmz = null;
      previous.obra.arquitetura = [];
      previous.reselectFiles = true;
    }
    return previous;
  }

  async function write(key, state) {
    const copy = structuredClone(state);
    pending++;
    try {
      // null impede que um rascunho antigo reapareça depois de limpar.
      await transaction("readwrite", store => store.put(copy, key));
      if (legacy(key)) localStorage.removeItem(legacyKey);
    } finally {
      pending--;
    }
  }

  function attachment(file, terrain) {
    const allowed = terrain ? /\.(kml|kmz)$/i : /\.(pdf|dwg|dxf|rvt|ifc|zip|jpe?g|png)$/i;
    if (!file.size || !allowed.test(file.name)) throw new Error("Selecione um arquivo válido e com conteúdo.");
    return { name: file.name, type: file.type, size: file.size, ref: crypto.randomUUID(), file };
  }

  function files(work) {
    return [work.kmz, ...work.arquitetura].filter(Boolean);
  }

  function checkFiles(work) {
    const list = files(work);
    if (list.length > 30 || list.reduce((size, item) => size + item.size, 0) > 100 * 1024 * 1024) {
      throw new Error("Envie até 30 arquivos, com no máximo 100 MB no total.");
    }
    if (list.some(item => !(item.file instanceof Blob) || item.file.size !== item.size)) {
      throw new Error("Selecione novamente os arquivos da obra.");
    }
    return list;
  }

  function metadata(payload) {
    return JSON.stringify(payload, (key, value) => key === "file" ? undefined : value);
  }

  function prepare(state, fields) {
    const signature = metadata(fields);
    if (state.transmission?.signature !== signature) {
      state.transmission = { signature, id: "SUB-" + crypto.randomUUID(), geradoEm: new Date().toISOString() };
    }
    const { id, geradoEm } = state.transmission;
    return { ...fields, id, geradoEm };
  }

  async function send(payload, token) {
    const data = new FormData();
    data.append("data", metadata(payload));
    if (token) data.append("token", token);
    for (const item of checkFiles(payload.obra)) data.append("attachments", item.file, item.name);
    const result = await escalaRequest("briefings", "POST", data);
    if (result.id !== payload.id) throw new Error("Recebimento não confirmado. Tente de novo.");
  }

  function encodeFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function download(payload) {
    const copy = JSON.parse(metadata(payload));
    const list = files(copy.obra);
    for (const [index, item] of checkFiles(payload.obra).entries()) {
      list[index].conteudo = await encodeFile(item.file);
    }
    const blob = new Blob([JSON.stringify(copy)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = (payload.obra.empreendimento || "obra").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-briefing.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  global.addEventListener("beforeunload", event => {
    if (pending) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  global.EscalaDrafts = { read, write, attachment, checkFiles, prepare, send, download };
})(window);
