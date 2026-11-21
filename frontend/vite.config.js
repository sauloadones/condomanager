import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/*.png"],
      manifest: {
        name: "CondoManager",
        short_name: "CondoManager",
        lang: "pt-BR",
        description: "Gestão simples. Condomínio conectado.",
        theme_color: "#122d44",
        background_color: "#f5f7fb",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [192, 512].map((tamanho) => ({
          src: `/icons/icon-${tamanho}.png`,
          sizes: `${tamanho}x${tamanho}`,
          type: "image/png",
          purpose: "any",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallbackDenylist: [/^\/api\//],
        // Dados pessoais e respostas da API não são armazenados pelo service worker.
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        configure(intermediario) {
          // Preserva a origem pública para a conferência de origem feita pelo Flask.
          intermediario.on("proxyReq", (requisicaoEncaminhada, requisicao) =>
            requisicaoEncaminhada.setHeader("Host", requisicao.headers.host),
          );
        },
      },
    },
  },
  preview: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        configure(intermediario) {
          intermediario.on("proxyReq", (requisicaoEncaminhada, requisicao) =>
            requisicaoEncaminhada.setHeader("Host", requisicao.headers.host),
          );
        },
      },
    },
  },
});
