// ============================================================================
// Demeter — Assistant IA desktop
// Licence : GNU Affero General Public License v3.0 (AGPL-3.0)
// ============================================================================

// Point d'accès unique au runtime Tauri. `withGlobalTauri` est désactivé dans
// tauri.conf.json : l'objet global `window.__TAURI__` n'existe plus, donc un script
// injecté (XSS) ne peut plus appeler librement toutes les commandes. Tous les appels au
// backend et aux plugins (dialog, fs, shell) passent par ce module.

import { invoke as coreInvoke, isTauri as coreIsTauri } from '@tauri-apps/api/core';

export type Invoke = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

/** Vrai dans l'application Tauri, faux dans un navigateur (développement avec `vite`). */
export function isTauriRuntime(): boolean {
  try {
    return (
      coreIsTauri() ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      typeof (window as any).__TAURI_INTERNALS__ !== 'undefined'
    );
  } catch {
    return false;
  }
}

/** `invoke` du backend, ou `undefined` hors Tauri. */
export function getInvoke(): Invoke | undefined {
  return isTauriRuntime() ? (coreInvoke as Invoke) : undefined;
}

export interface SaveFilter { name: string; extensions: string[] }

/**
 * Boîte de dialogue « Enregistrer sous » (plugin dialog). Renvoie le chemin choisi, `null` si
 * l'utilisateur annule. NB : la commande attend un paramètre nommé `options`
 * (cf. tauri-plugin-dialog `commands.rs`, `save(window, dialog, options)`), pas `payload`.
 * Le plugin ajoute ce seul fichier au périmètre du plugin fs : aucun accès disque plus large.
 */
export async function saveDialog(defaultPath: string, filters: SaveFilter[]): Promise<string | null> {
  const dest = await coreInvoke<string | null>('plugin:dialog|save', { options: { defaultPath, filters } });
  return dest ?? null;
}

/**
 * « Enregistrer sous » puis écriture du contenu dans le fichier choisi. Renvoie le chemin, ou
 * `null` si annulé ; rejette en cas d'échec (l'appelant peut se rabattre sur un téléchargement).
 * La commande `plugin:fs|write_file` lit le chemin dans l'en-tête `path` (encodé) et le contenu
 * dans le corps brut de la requête (cf. tauri-plugin-fs `write_file_inner`), et exige la
 * permission `fs:allow-write-file`.
 */
export async function saveBytesWithDialog(
  bytes: Uint8Array,
  defaultPath: string,
  filters: SaveFilter[],
): Promise<string | null> {
  const dest = await saveDialog(defaultPath, filters);
  if (!dest) return null;
  await coreInvoke('plugin:fs|write_file', bytes, { headers: { path: encodeURIComponent(dest) } });
  return dest;
}

/**
 * Sélecteur de dossier (plugin dialog). Renvoie le chemin choisi, ou `null` si annulé.
 * Paramètre nommé `options` (cf. tauri-plugin-dialog `commands.rs`, `open(window, dialog, options)`).
 */
export async function openDirectoryDialog(title: string): Promise<string | null> {
  const picked = await coreInvoke<string | string[] | null>('plugin:dialog|open', {
    options: { directory: true, multiple: false, title },
  });
  const path = Array.isArray(picked) ? picked[0] : picked;
  return path ?? null;
}

/**
 * Ouvre une URL http(s) ou mailto: dans le navigateur par défaut (même commande que
 * `@tauri-apps/plugin-shell`, soumise à la permission `shell:allow-open`).
 * Hors Tauri (développement) : nouvel onglet.
 */
export async function openExternal(url: string): Promise<void> {
  if (!isTauriRuntime()) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await coreInvoke('plugin:shell|open', { path: url });
}
