// Os endereços do Figma são temporários. Os arquivos locais fazem parte do projeto.
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
const recursosVisuais = JSON.parse(await readFile(new URL('../design/assets.json', import.meta.url)));
const diretorio = new URL('../frontend/public/assets/', import.meta.url);
await mkdir(diretorio, {
  recursive: true
});
const fila = Object.entries(recursosVisuais).filter(([nome]) => /^[a-f0-9]+\.(svg|png)$/.test(nome));
await Promise.all(Array.from({
  length: 6
}, async () => {
  while (fila.length) {
    const [nome, endereco] = fila.shift();
    const destino = new URL(nome, diretorio);
    try {
      if ((await stat(destino)).size > 0) continue;
    } catch {}
    const resposta = await fetch(endereco);
    if (!resposta.ok) throw new Error(`${nome}: HTTP ${resposta.status}`);
    await writeFile(destino, Buffer.from(await resposta.arrayBuffer()));
  }
}));
console.log(`${Object.keys(recursosVisuais).length} assets locais verificados.`);
