// Garante que o node_modules tem as dependências críticas ao build.
//
// O npm do servidor de build (Node 24, npm 11 com allowScripts) por vezes deixa
// o install incompleto — a árvore sai trunca (123 de ~225 pacotes) e o
// `next build` rebenta com "Cannot find module '@tailwindcss/postcss'". Nesse
// caso corrimos `npm ci` (instalação limpa a partir do lock) e voltamos ao
// build normal.

import { execSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

function log(msg) {
  console.log(`[dependencias] ${msg}`);
}

const criticos = [
  "next/dist/server/lib/start-server.js",
  "@tailwindcss/postcss",
  "tailwindcss/package.json",
  "@prisma/client",
  "typescript",
];

const emFalta = (raiz) => criticos.some((c) => !existsSync(path.join(raiz, "node_modules", c)));

const raiz = process.cwd();
if (!emFalta(raiz)) {
  log("node_modules completo — nada a fazer.");
  process.exit(0);
}

log("node_modules incompleto (npm do servidor deixa a árvore trunca) — a correr `npm ci`…");
const r = spawnSync("npm", ["ci", "--include=dev", "--no-audit", "--no-fund"], {
  stdio: "inherit",
  cwd: raiz,
  timeout: 600_000,
});
if (r.status !== 0) {
  log("ERRO: npm ci falhou — o build vai continuar e pode falhar nos passos seguintes.");
}
