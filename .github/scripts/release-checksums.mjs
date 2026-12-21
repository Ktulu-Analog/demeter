// Calcule les sommes SHA-256 des installeurs produits par tauri-action.
//
// Usage :  ARTIFACT_PATHS='["/chemin/a.deb","/chemin/b.AppImage"]' node release-checksums.mjs <plateforme>
//
// ARTIFACT_PATHS est la sortie `artifactPaths` de tauri-action (tableau JSON de chemins).
// Écrit `SHA256SUMS-<plateforme>.txt` au format de `sha256sum` (« <empreinte>  <fichier> », vérifiable
// avec `sha256sum -c`), et publie son nom dans la sortie `file` de l'étape GitHub Actions.

import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const platform = (process.argv[2] ?? 'inconnue').replace(/[^A-Za-z0-9_-]/g, '');
let paths;
try {
  paths = JSON.parse(process.env.ARTIFACT_PATHS ?? '[]');
} catch (e) {
  console.error(`ARTIFACT_PATHS n'est pas un JSON valide : ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(paths)) {
  console.error('ARTIFACT_PATHS doit être un tableau JSON.');
  process.exit(1);
}

const lines = [];
const seen = new Set();
for (const p of paths) {
  if (typeof p !== 'string' || !statSync(p, { throwIfNoEntry: false })?.isFile()) continue;
  const name = basename(p);
  if (seen.has(name)) {
    console.error(`Deux artefacts portent le même nom : ${name}`);
    process.exit(1);
  }
  seen.add(name);
  lines.push(`${createHash('sha256').update(readFileSync(p)).digest('hex')}  ${name}`);
}

if (lines.length === 0) {
  console.error('Aucun installeur trouvé : release sans somme de contrôle refusée.');
  process.exit(1);
}

const file = `SHA256SUMS-${platform}.txt`;
writeFileSync(file, lines.join('\n') + '\n');
console.log(lines.join('\n'));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `file=${file}\n`);
