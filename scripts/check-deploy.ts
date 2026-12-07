/** Check rendered assets before publishing them. */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertManaged, loadState, saveState } from './setup/install';
import { renderSite, sitePages } from './setup/site';

export async function checkDeploy(root = process.cwd()): Promise<void> {
  const config = await readFile(resolve(root, 'wrangler.toml'), 'utf8');
  const assets = config.match(/\[assets\]([\s\S]*?)(?=\n\[|$)/)?.[1];
  const directory = assets?.match(/directory\s*=\s*["']([^"'\n]+)["']/)?.[1];
  if (!directory)
    throw Error(
      'No explicit asset directory; preserve the existing deployment and review local configuration.',
    );
  const ownerEmail = config
    .match(/^\s*OWNER_EMAIL\s*=\s*["']([^"'\r\n]+)["']/m)?.[1]
    ?.trim()
    .toLowerCase();
  for (const path of sitePages) {
    const html = await readFile(resolve(root, directory, path), 'utf8');
    if (/\{\{[A-Z_]+\}\}/.test(html))
      throw Error(
        'Unrendered site templates were blocked. Run the wizard in a clean clone, or preserve your legacy personalized assets; do not overwrite the live site.',
      );
    const addresses = html.match(/[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*\.[a-z]{2,63}/gi);
    if (ownerEmail && addresses?.some((address) => address.toLowerCase() === ownerEmail))
      throw Error(
        'Public site assets still contain the private Google login email. Render updated pages before deploying.',
      );
  }
}

export async function prepareDeploy(root = process.cwd()): Promise<void> {
  const state = await loadState(root);
  if (state) {
    await assertManaged(root, state);
    const config = await readFile(resolve(root, 'wrangler.toml'), 'utf8');
    // Older managed configurations left version URLs on, exposing superseded assets.
    if (!/^preview_urls\s*=\s*false\s*$/m.test(config)) await saveState(root, state);
    await renderSite(root, state);
  }
  await checkDeploy(root);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await checkDeploy();
  } catch {
    console.error(
      '部署已停止 / Deployment stopped: public assets are missing, unrendered, or contain a private login address. See DEPLOY.md before retrying.',
    );
    process.exitCode = 1;
  }
}
