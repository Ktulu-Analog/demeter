// Teste le PROTOCOLE des appels aux plugins Tauri (noms de paramètres, en-têtes, corps brut),
// tel qu'il ressort du code source de tauri-plugin-dialog 2.7 et tauri-plugin-fs 2.5.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = { tauri: true };
const invokeMock = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
  isTauri: () => state.tauri,
}));

import { getInvoke, openDirectoryDialog, openExternal, saveBytesWithDialog, saveDialog } from './tauriBridge';

const DOCX = [{ name: 'Word Document', extensions: ['docx'] }];

beforeEach(() => {
  invokeMock.mockReset();
  state.tauri = true;
});

describe('saveDialog', () => {
  it('appelle plugin:dialog|save avec le paramètre `options` (pas `payload`)', async () => {
    invokeMock.mockResolvedValueOnce('/tmp/x.docx');
    expect(await saveDialog('x.docx', DOCX)).toBe('/tmp/x.docx');
    expect(invokeMock).toHaveBeenCalledWith('plugin:dialog|save', {
      options: { defaultPath: 'x.docx', filters: DOCX },
    });
  });

  it('renvoie null quand l\'utilisateur annule', async () => {
    invokeMock.mockResolvedValueOnce(null);
    expect(await saveDialog('x.docx', DOCX)).toBeNull();
  });
});

describe('saveBytesWithDialog', () => {
  it('écrit le corps brut avec le chemin encodé dans l\'en-tête `path`', async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]);
    const dest = '/home/éloïse/Mon rapport #1.docx';
    invokeMock.mockResolvedValueOnce(dest).mockResolvedValueOnce(undefined);

    expect(await saveBytesWithDialog(bytes, 'rapport.docx', DOCX)).toBe(dest);

    expect(invokeMock).toHaveBeenCalledTimes(2);
    const [cmd, body, opts] = invokeMock.mock.calls[1];
    expect(cmd).toBe('plugin:fs|write_file');
    expect(body).toBe(bytes); // corps brut, pas un objet JSON
    expect(body).toBeInstanceOf(Uint8Array);
    expect(opts).toEqual({ headers: { path: encodeURIComponent(dest) } });
    expect(decodeURIComponent(opts.headers.path)).toBe(dest);
  });

  it('n\'écrit rien si l\'utilisateur annule', async () => {
    invokeMock.mockResolvedValueOnce(null);
    expect(await saveBytesWithDialog(new Uint8Array([1]), 'x.docx', DOCX)).toBeNull();
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it('propage l\'échec d\'écriture (l\'appelant se rabat sur un téléchargement)', async () => {
    invokeMock.mockResolvedValueOnce('/tmp/x.docx').mockRejectedValueOnce(new Error('fs.write_file not allowed'));
    await expect(saveBytesWithDialog(new Uint8Array([1]), 'x.docx', DOCX)).rejects.toThrow('not allowed');
  });
});

describe('openDirectoryDialog', () => {
  it('appelle plugin:dialog|open avec le paramètre `options` (dossier, sélection unique)', async () => {
    invokeMock.mockResolvedValueOnce('/home/u/mcp');
    expect(await openDirectoryDialog('Dossier MCP')).toBe('/home/u/mcp');
    expect(invokeMock).toHaveBeenCalledWith('plugin:dialog|open', {
      options: { directory: true, multiple: false, title: 'Dossier MCP' },
    });
  });

  it('accepte un tableau, et renvoie null quand l\'utilisateur annule', async () => {
    invokeMock.mockResolvedValueOnce(['/a', '/b']);
    expect(await openDirectoryDialog('t')).toBe('/a');
    invokeMock.mockResolvedValueOnce(null);
    expect(await openDirectoryDialog('t')).toBeNull();
  });
});

describe('openExternal / getInvoke', () => {
  it('ouvre via plugin:shell|open dans Tauri', async () => {
    invokeMock.mockResolvedValueOnce(undefined);
    await openExternal('https://www.legifrance.gouv.fr/');
    expect(invokeMock).toHaveBeenCalledWith('plugin:shell|open', { path: 'https://www.legifrance.gouv.fr/' });
  });

  it('hors Tauri : pas d\'invoke, et ouverture dans un nouvel onglet', async () => {
    state.tauri = false;
    expect(getInvoke()).toBeUndefined();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await openExternal('https://example.org/');
    expect(open).toHaveBeenCalledWith('https://example.org/', '_blank', 'noopener,noreferrer');
    expect(invokeMock).not.toHaveBeenCalled();
    open.mockRestore();
  });
});
