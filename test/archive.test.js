import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ZipArchive } from 'archiver';
import JSZip from 'jszip';

// Cover both readdir-glob entry points used by Archiver after the security override.
for (const mode of ['directory', 'glob']) {
  test(`archives nested files with ${mode}`, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), 'sourceprinter-archive-test-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(path.join(root, 'nested'));
    await writeFile(path.join(root, 'first.pdf'), 'first PDF');
    await writeFile(path.join(root, 'nested', 'second.pdf'), 'second PDF');
    await writeFile(path.join(root, 'ignore.txt'), 'not a PDF');

    const archive = new ZipArchive();
    const chunks = [];
    const complete = new Promise((resolve, reject) => {
      archive.on('data', chunk => chunks.push(chunk));
      archive.on('error', reject);
      archive.on('warning', reject);
      archive.on('end', resolve);
    });
    if (mode === 'directory') archive.directory(root, false);
    else archive.glob('**/*.pdf', { cwd: root });
    await Promise.all([archive.finalize(), complete]);

    const zip = await JSZip.loadAsync(Buffer.concat(chunks));
    assert.equal(await zip.file('first.pdf').async('string'), 'first PDF');
    assert.equal(await zip.file('nested/second.pdf').async('string'), 'second PDF');
    assert.equal(Boolean(zip.file('ignore.txt')), mode === 'directory');
  });
}
