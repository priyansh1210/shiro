import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileDoc } from '../tools/file-doc.mjs';
import { resumeMarkdownToHtml } from '../tools/resume-html.mjs';
import { listResumes, shortLabel } from '../ui/server.mjs';

test('fileDoc moves files into section folders, sanitizes names, and never overwrites', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shiro-filedoc-'));
  try {
    const incoming = path.join(tmp, 'memory', 'incoming');
    fs.mkdirSync(incoming, { recursive: true });

    const first = path.join(incoming, 'My Cert (2025).PDF');
    fs.writeFileSync(first, 'cert-1');
    const moved1 = fileDoc('memory/incoming/My Cert (2025).PDF', 'certificates', tmp);
    assert.equal(moved1, 'memory/documents/certificates/my-cert-2025.pdf');
    assert.equal(fs.readFileSync(path.join(tmp, moved1), 'utf8'), 'cert-1');

    const second = path.join(incoming, 'My Cert (2025).pdf');
    fs.writeFileSync(second, 'cert-2');
    const moved2 = fileDoc('memory/incoming/My Cert (2025).pdf', 'certificates', tmp);
    assert.equal(moved2, 'memory/documents/certificates/my-cert-2025-2.pdf');
    assert.equal(fs.readFileSync(path.join(tmp, moved1), 'utf8'), 'cert-1');
    assert.equal(fs.readFileSync(path.join(tmp, moved2), 'utf8'), 'cert-2');

    const resume = path.join(incoming, 'Jane Doe Resume.md');
    fs.writeFileSync(resume, '# Jane Doe');
    const movedResume = fileDoc('memory/incoming/Jane Doe Resume.md', 'resumes/Base Resume!.md', tmp);
    assert.equal(movedResume, 'memory/resume/base-resume.md');

    assert.throws(() => fileDoc('outside.txt', 'other', tmp), /inside memory/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('resumeMarkdownToHtml turns bare URLs, emails, and contact domains into links', () => {
  const md = [
    '# Jane Doe',
    'London, UK · jane@example.com · linkedin.com/in/janedoe · janedoe.dev',
    '## Projects',
    '### **Acme Tool** | 2025',
    '- Docs at https://example.com/docs and repo github.com/acme/tool.',
  ].join('\n');

  const html = resumeMarkdownToHtml(md, '<!doctype html><html><head><title>x</title></head><body><!-- RESUME_CONTENT --></body></html>');
  assert.match(html, /<a href="mailto:jane@example\.com">jane@example\.com<\/a>/);
  assert.match(html, /<a href="https:\/\/linkedin\.com\/in\/janedoe">linkedin\.com\/in\/janedoe<\/a>/);
  assert.match(html, /<a href="https:\/\/janedoe\.dev">janedoe\.dev<\/a>/);
  assert.match(html, /<a href="https:\/\/example\.com\/docs">example\.com\/docs<\/a>|<a href="https:\/\/example\.com\/docs">https:\/\/example\.com\/docs<\/a>/);
  assert.match(html, /<a href="https:\/\/github\.com\/acme\/tool">GitHub<\/a>/);
});

test('listResumes parses ## Resumes lines including notes with colons and builds short labels', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shiro-resumes-'));
  try {
    const memoryDir = path.join(tmp, 'memory');
    const resumeDir = path.join(memoryDir, 'resume');
    const runDir = path.join(tmp, 'runs', '2026-01-01-acme');
    fs.mkdirSync(resumeDir, { recursive: true });
    fs.mkdirSync(runDir, { recursive: true });

    fs.writeFileSync(path.join(resumeDir, 'backend.pdf'), 'pdf');
    fs.writeFileSync(path.join(resumeDir, 'pm.md'), '# PM');
    fs.writeFileSync(path.join(runDir, 'resume.pdf'), 'pdf');
    fs.writeFileSync(
      path.join(memoryDir, 'profile.md'),
      [
        '# Profile',
        '## Resumes',
        '- Backend Engineer (v3: leads with Go and SQL): `memory/resume/backend.pdf`',
        '- Product Manager, Growth & Platform: memory/resume/pm.md',
        '- Missing Role: memory/resume/does-not-exist.pdf',
      ].join('\n'),
    );

    const items = listResumes(tmp);
    assert.equal(items.length, 3);
    assert.deepEqual(items[0], {
      role: 'Backend Engineer (v3: leads with Go and SQL)',
      label: 'Backend Engineer',
      path: 'memory/resume/backend.pdf',
      kind: 'base',
    });
    assert.deepEqual(items[1], {
      role: 'Product Manager, Growth & Platform',
      label: 'Product Manager',
      path: 'memory/resume/pm.md',
      kind: 'base',
    });
    assert.deepEqual(items[2], {
      role: 'Tailored: 2026-01-01-acme',
      label: 'Tailored: 2026-01-01-acme',
      path: 'runs/2026-01-01-acme/resume.pdf',
      kind: 'tailored',
    });

    assert.equal(
      shortLabel('Senior Principal Distributed Systems Architect Lead Engineer'),
      'Senior Principal Distributed Systems…',
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
