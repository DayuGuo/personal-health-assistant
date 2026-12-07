import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8');
const folderId = 'archive-folder';
const owner = { type: 'user', role: 'owner' };
const privateFolder = {
  mimeType: 'application/vnd.google-apps.folder',
  ownedByMe: true,
  shared: false,
};
const privacyError = /Archive privacy could not be verified/;

function loadScript(response: (url: URL, method?: string) => unknown) {
  const request = vi.fn((url: string, method?: string) => response(new URL(url), method));
  const updateContent = vi.fn();
  const releaseLock = vi.fn();
  const properties: Record<string, string> = { folderId, statusId: 'status-file' };
  const globals = {
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock }) },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (key: string) => properties[key] }),
    },
    Utilities: { formatDate: () => '2026-01-01', getUuid: () => 'test-uuid' },
  };
  const script = runInNewContext(
    [source, '({ requirePrivateArchiveItem_, readArchiveFile_, syncDaily })'].join('\n'),
    globals,
  ) as {
    requirePrivateArchiveItem_: (id: string, folder?: string) => void;
    readArchiveFile_: (id: string, folder: string) => unknown;
    syncDaily: () => unknown;
  };
  Object.assign(globals, { request_: request, updateContent_: updateContent });
  return { script, request, updateContent, releaseLock };
}

describe('optional Apps Script archive privacy', () => {
  it('accepts an owner-only My Drive folder and requests published permissions', () => {
    const { script } = loadScript((url) => {
      if (!url.pathname.endsWith('/permissions')) return privateFolder;
      expect(url.searchParams.get('supportsAllDrives')).toBe('true');
      expect(url.searchParams.get('includePermissionsForView')).toBe('published');
      return { permissions: [owner] };
    });
    expect(() => script.requirePrivateArchiveItem_(folderId)).not.toThrow();
  });

  it.each([
    'user',
    'group',
    'domain',
    'anyone',
  ])('blocks %s access even on a later permissions page and never writes failure status', (type) => {
    const { script, request, updateContent, releaseLock } = loadScript((url) => {
      if (url.pathname.endsWith('/identity')) return { healthUserId: 'synthetic' };
      if (!url.pathname.endsWith('/permissions')) return privateFolder;
      return url.searchParams.has('pageToken')
        ? { permissions: [{ type, role: 'reader' }] }
        : { permissions: [owner], nextPageToken: 'synthetic-next-page' };
    });
    expect(() => script.syncDaily()).toThrow(privacyError);
    expect(request).toHaveBeenCalledTimes(4);
    expect(updateContent).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledOnce();
  });

  it.each([
    { name: 'shared-drive folder', file: { ...privateFolder, driveId: 'synthetic-drive' } },
    { name: 'unverified permissions', file: privateFolder },
  ])('fails closed for a $name without exposing the API error', ({ file }) => {
    const { script } = loadScript((url) => {
      if (url.pathname.endsWith('/permissions')) throw new Error('unexpected synthetic detail');
      return file;
    });
    expect(() => script.requirePrivateArchiveItem_(folderId)).toThrow(privacyError);
  });

  it('does not read the content of a shared archive file', () => {
    const { script, request } = loadScript(() => ({
      ...privateFolder,
      mimeType: 'application/json',
      parents: [folderId],
      shared: true,
    }));
    expect(() => script.readArchiveFile_('snapshot-file', folderId)).toThrow(privacyError);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0]).not.toContain('alt=media');
  });

  it('skips failure status if the folder becomes shared after the first check', () => {
    let metadataReads = 0;
    const { script, request, updateContent } = loadScript((url) => {
      if (url.pathname.endsWith('/identity')) return { healthUserId: 'synthetic' };
      if (url.pathname.endsWith('/permissions')) return { permissions: [owner] };
      if (url.pathname.split('/').pop() === folderId) {
        metadataReads += 1;
        return { ...privateFolder, shared: metadataReads > 1 };
      }
      throw new Error('Synthetic Health failure');
    });
    expect(() => script.syncDaily()).toThrow('Synthetic Health failure');
    expect(metadataReads).toBe(2);
    expect(request.mock.calls.some(([url]) => url.includes('status-file'))).toBe(false);
    expect(updateContent).not.toHaveBeenCalled();
  });
});
