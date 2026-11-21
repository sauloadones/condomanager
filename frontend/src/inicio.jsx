import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./estilos.css";
import "./ajustes.css";
import Aplicacao from "./Aplicacao.jsx";
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Aplicacao />
  </React.StrictMode>,
);
