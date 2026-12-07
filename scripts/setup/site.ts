import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { type SetupState, validateState } from './config';

export const sitePages = [
  'index.html',
  'privacy/index.html',
  'terms/index.html',
  'visualize/index.html',
  'start/index.html',
] as const;
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export async function renderSite(root: string, state: SetupState): Promise<void> {
  const { origin, ownerName, ownerEmail, publicContactEmail, daily } = validateState(state);
  const target = resolve(root, '.setup/site');
  await mkdir(target, { recursive: true });
  await cp(resolve(root, 'public'), target, { recursive: true });
  const dailyNote =
    daily === 'off'
      ? '未启用每日归档。Daily archiving is disabled.'
      : daily === 'existing'
        ? '每日归档由维护者原有的独立任务处理。Daily archiving is handled by the owner’s existing separate task.'
        : '每日归档为可选扩展，需另行安装和授权。Daily archiving is optional and requires separate installation and consent.';
  const contact = escapeHtml(publicContactEmail ?? '');
  const safeName = ownerName.toLowerCase().includes(ownerEmail) ? 'Personal Health' : ownerName;
  const html: Record<string, string> = {
    PUBLIC_ORIGIN: escapeHtml(origin),
    OWNER_NAME: escapeHtml(safeName),
    PUBLIC_CONTACT: contact ? ` · <a href="mailto:${contact}">${contact}</a>` : '',
    DAILY_NOTE: escapeHtml(dailyNote),
  };
  for (const name of sitePages) {
    const path = resolve(target, name);
    const source = await readFile(path, 'utf8');
    await writeFile(
      path,
      source.replace(/\{\{([A-Z_]+)\}\}/g, (_, key: string) => {
        if (!Object.hasOwn(html, key)) throw Error('Unknown site placeholder');
        return html[key]!;
      }),
    );
  }
}
