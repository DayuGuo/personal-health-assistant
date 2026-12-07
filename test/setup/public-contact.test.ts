import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkDeploy, prepareDeploy } from '../../scripts/check-deploy';
import { type SetupState, validateState } from '../../scripts/setup/config';
import { saveState } from '../../scripts/setup/install';
import { renderSite, sitePages } from '../../scripts/setup/site';

const ownerEmail = 'owner@example.org';
const contactEmail = 'health+owner@example.org';
const state: SetupState = {
  version: 1,
  language: 'en',
  ownerEmail,
  ownerName: 'Owner <test>',
  origin: 'https://health.example.org',
  workerName: 'test-health',
  daily: 'off',
  domainBinding: true,
  installId: 'abc123def456',
};
const dirs: string[] = [];

async function siteFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'health-contact-test-'));
  dirs.push(root);
  await cp(resolve('public'), join(root, 'public'), { recursive: true });
  return root;
}

const page = (root: string, path: string) => join(root, '.setup/site', path);

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('public contact information', () => {
  it('keeps the login email and contact links off all five pages by default', async () => {
    const root = await siteFixture();
    await renderSite(root, state);
    for (const path of sitePages) {
      const html = await readFile(page(root, path), 'utf8');
      expect(html).not.toContain(ownerEmail);
      expect(html).not.toContain('mailto:');
      expect(html).not.toContain('{{');
    }
    expect(await readFile(page(root, 'privacy/index.html'), 'utf8')).toContain(
      'Owner &#60;test&#62;',
    );
  });

  it('renders only an explicitly separate address and removes it when cleared', async () => {
    const root = await siteFixture();
    const linked = { ...state, publicContactEmail: ` ${contactEmail} ` };
    await saveState(root, linked);
    await prepareDeploy(root);
    const privacy = page(root, 'privacy/index.html');
    expect(await readFile(privacy, 'utf8')).toContain(`href="mailto:${contactEmail}"`);
    const config = await readFile(join(root, 'wrangler.toml'), 'utf8');
    expect(config).toContain(`OWNER_EMAIL = "${ownerEmail}"`);
    expect(config).not.toContain(contactEmail);

    await renderSite(root, { ...linked, publicContactEmail: '' });
    expect(await readFile(privacy, 'utf8')).not.toContain('mailto:');
  });

  it('keeps the login email private when it was entered as a name or contact', async () => {
    const root = await siteFixture();
    const ownerName = `Account ${ownerEmail.toUpperCase()}`;
    await renderSite(root, { ...state, ownerName });
    const html = await readFile(page(root, 'index.html'), 'utf8');
    expect(html).not.toContain(ownerEmail.toUpperCase());
    expect(() => validateState({ ...state, publicContactEmail: ownerEmail.toUpperCase() })).toThrow(
      /use an address different from the owner Google login/i,
    );
  });

  it('blocks stale public assets and replaces them from existing managed state on deploy', async () => {
    const root = await siteFixture();
    await renderSite(root, state);
    const privacy = page(root, 'privacy/index.html');
    await writeFile(privacy, `<footer><a href="mailto:${ownerEmail}">Owner</a></footer>`);
    await saveState(root, { ...state, publicDeployed: true });
    const configPath = join(root, 'wrangler.toml');
    const savedConfig = await readFile(configPath, 'utf8');

    await expect(checkDeploy(root)).rejects.toThrow(/still contain the private Google login email/);
    await prepareDeploy(root);

    expect(await readFile(privacy, 'utf8')).not.toContain(ownerEmail);
    expect(await readFile(configPath, 'utf8')).toBe(savedConfig);
  });

  it('turns off public version URLs when updating a legacy managed site', async () => {
    const root = await siteFixture();
    const legacy = { ...state };
    await saveState(root, legacy);
    const configPath = join(root, 'wrangler.toml');
    const previous = (await readFile(configPath, 'utf8')).replace('preview_urls = false\n', '');
    legacy.configHash = createHash('sha256').update(previous).digest('hex');
    await writeFile(configPath, previous);
    await writeFile(join(root, '.setup/state.json'), JSON.stringify(legacy));

    await prepareDeploy(root);
    expect(await readFile(configPath, 'utf8')).toBe(
      previous.replace('workers_dev = true\n', 'workers_dev = true\npreview_urls = false\n'),
    );
    await expect(prepareDeploy(root)).resolves.toBeUndefined();
  });

  it('uses existing manually managed pages without regenerating them', async () => {
    const root = await siteFixture();
    await renderSite(root, state);
    await rename(join(root, '.setup/site'), join(root, 'managed-elsewhere'));
    const privacy = join(root, 'managed-elsewhere/privacy/index.html');
    const custom = '<p>Hand-maintained policy</p>';
    await writeFile(privacy, custom);
    await writeFile(
      join(root, 'wrangler.toml'),
      `[vars]\nOWNER_EMAIL = '${ownerEmail}'\n[assets]\ndirectory = 'managed-elsewhere'\n`,
    );

    await prepareDeploy(root);
    expect(await readFile(privacy, 'utf8')).toBe(custom);
  });
});
