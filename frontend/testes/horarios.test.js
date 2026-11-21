import teste from "node:test";
import verificar from "node:assert/strict";
import { execFileSync } from "node:child_process";
teste("datas e horários permanecem em Brasília em navegadores de outros fusos", () => {
  const codigo = `
    import verificar from 'node:assert/strict';
    import { formatarDataHora, formatarData, dataLocal } from './src/api.js';
    verificar.match(formatarDataHora('2026-11-18T14:30:00'), /14:30:00/);
    verificar.match(formatarDataHora('2026-11-18T17:30:00Z'), /14:30:00/);
    verificar.equal(formatarDataHora('2026-11-18T14:30:00-03:00'), formatarDataHora('2026-11-18T17:30:00Z'));
    verificar.match(formatarData('2026-11-18'), /^18 /);
    verificar.match(formatarData('2026-11-19T01:00:00Z'), /^18 /);
    const DataOriginal = Date;
    globalThis.Date = class extends DataOriginal {
      constructor(...argumentos) { super(...(argumentos.length ? argumentos : ['2026-11-19T01:00:00Z'])); }
    };
    verificar.equal(dataLocal(), '2026-11-18');
    verificar.equal(dataLocal(new Date(2026, 10, 18)), '2026-11-18');
  `;
  for (const fuso of ["UTC", "Asia/Tokyo", "America/Los_Angeles", "America/Sao_Paulo"]) {
    execFileSync(process.execPath, ["--input-type=module", "-e", codigo], {
      cwd: new URL("../", import.meta.url),
      env: {
        ...process.env,
        TZ: fuso
      }
    });
  }
});
