import teste from "node:test";
import verificar from "node:assert/strict";
import { buildSync } from "esbuild";
import { writeFileSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
teste("seletor mantém um campo visível e envia ISO após digitação e renderizações", async () => {
  const ambienteDom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost",
    pretendToBeVisual: true
  });
  for (const chave of ["window", "document", "navigator", "HTMLElement", "Node", "Event"]) {
    Object.defineProperty(globalThis, chave, {
      value: ambienteDom.window[chave],
      configurable: true
    });
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const pacote = new URL("./.teste-campo-data.mjs", import.meta.url);
  const resultado = buildSync({
    entryPoints: [fileURLToPath(new URL("../src/CampoData.jsx", import.meta.url))],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    jsx: "automatic",
    external: ["react", "react/jsx-runtime"],
    loader: {
      ".css": "empty"
    }
  });
  writeFileSync(pacote, resultado.outputFiles[0].text);
  const raiz = createRoot(document.getElementById("root"));
  try {
    const {
      CampoData
    } = await import(pacote.href);
    const renderizar = rotulo => act(async () => raiz.render(React.createElement(React.StrictMode, null, React.createElement(CampoData, {
      label: rotulo,
      type: "datetime-local",
      name: "starts_at",
      required: true
    }))));
    await renderizar("Início");
    verificar.equal(document.querySelectorAll('input[type="text"]').length, 1);
    verificar.equal(document.querySelectorAll('input[type="hidden"]').length, 1);
    const entrada = document.querySelector('input[type="text"]');
    await act(async () => {
      entrada.value = "18/11/2026 08:00";
      entrada.dispatchEvent(new ambienteDom.window.FocusEvent("blur"));
    });
    verificar.equal(document.querySelector('[name="starts_at"]').value, "2026-11-18T08:00");
    await renderizar("Início da visita");
    verificar.equal(document.querySelectorAll('input[type="text"]').length, 1);
    verificar.equal(entrada.value, "18/11/2026 08:00");
    await act(async () => raiz.render(null));
    await renderizar("Início");
    verificar.equal(document.querySelectorAll('input[type="text"]').length, 1);
    verificar.equal(document.querySelector('[name="starts_at"]').value, "");
  } finally {
    await act(async () => raiz.unmount());
    unlinkSync(pacote);
    ambienteDom.window.close();
  }
});
