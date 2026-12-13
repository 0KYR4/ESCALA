(function (global) {
  "use strict";

  global.escalaRequest = async function (path, method = "GET", data) {
    const headers = { "X-Escala": "1" };
    let body = data;
    if (data !== undefined && !(data instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(data);
    }
    let response;
    try {
      response = await fetch("/api/" + path, { method, headers, body, cache: "no-store" });
    } catch {
      throw new Error("Sem conexão com o servidor. Tente novamente.");
    }
    if (response.status === 401 && path !== "login") {
      global.top.location.replace("/login.html");
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const fallback = response.status === 413 ? "Arquivo grande demais." : "O servidor não confirmou a operação. Tente novamente.";
      throw new Error(result?.error || fallback);
    }
    return result;
  };
})(window);
