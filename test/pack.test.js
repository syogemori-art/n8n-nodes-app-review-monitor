'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const pkg = require('../package.json');

/**
 * Guards what npm would actually upload. A build that silently emits nothing
 * still passes every other test — it only shows up here, and on npm.
 */
test('the published tarball contains the nodes and the credential', () => {
	const output = execFileSync('npm', ['pack', '--dry-run', '--json'], {
		cwd: root,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
	});

	const files = JSON.parse(output)[0].files.map((file) => file.path);

	for (const entry of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) {
		assert.ok(files.includes(entry), `${entry} would not be published`);
	}

	assert.ok(
		files.some((file) => file.endsWith('.svg')),
		'icons would not be published',
	);
	assert.ok(files.includes('README.md'));
});

test('provenance publishing is possible for this package', () => {
	// npm refuses to attach provenance to a new package unless access is public.
	assert.equal(pkg.publishConfig.access, 'public');
});
