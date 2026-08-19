'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const pkg = require('../package.json');

const {
	AppReviewMonitorApi,
} = require('../dist/credentials/AppReviewMonitorApi.credentials.js');
const { AppReviewMonitor } = require('../dist/nodes/AppReviewMonitor/AppReviewMonitor.node.js');
const {
	AppReviewMonitorTrigger,
} = require('../dist/nodes/AppReviewMonitor/AppReviewMonitorTrigger.node.js');

test('n8n entry points in package.json exist in the build output', () => {
	for (const entry of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) {
		assert.ok(fs.existsSync(path.join(root, entry)), `${entry} is missing from dist`);
	}
});

test('the package is discoverable as a community node', () => {
	assert.ok(pkg.keywords.includes('n8n-community-node-package'));
	assert.equal(pkg.name, 'n8n-nodes-app-review-monitor');
	assert.equal(pkg.dependencies, undefined, 'runtime dependencies block verification');
});

test('icons referenced by the nodes and credential are shipped', () => {
	const iconPaths = [
		['dist/nodes/AppReviewMonitor', new AppReviewMonitor().description.icon],
		['dist/nodes/AppReviewMonitor', new AppReviewMonitorTrigger().description.icon],
		['dist/credentials', new AppReviewMonitorApi().icon],
	];

	for (const [base, icon] of iconPaths) {
		for (const variant of Object.values(icon)) {
			const file = path.join(root, base, variant.replace('file:', ''));
			assert.ok(fs.existsSync(file), `${variant} is missing`);
		}
	}
});

test('both nodes use the credential this package defines', () => {
	const credentialName = new AppReviewMonitorApi().name;

	for (const NodeClass of [AppReviewMonitor, AppReviewMonitorTrigger]) {
		const { credentials } = new NodeClass().description;
		assert.equal(credentials[0].name, credentialName);
		assert.equal(credentials[0].required, true);
	}
});

test('the credential sends the token as a bearer header and can be tested', () => {
	const credential = new AppReviewMonitorApi();

	assert.equal(
		credential.authenticate.properties.headers.Authorization,
		'=Bearer {{$credentials.apiToken}}',
	);
	assert.equal(credential.test.request.baseURL, 'https://api.apify.com');
	assert.equal(credential.test.request.url, '/v2/users/me');
});

test('the trigger polls and takes no input', () => {
	const { polling, inputs, outputs, group } = new AppReviewMonitorTrigger().description;

	assert.equal(polling, true);
	assert.deepEqual(inputs, []);
	assert.deepEqual(outputs, ['main']);
	assert.deepEqual(group, ['trigger']);
});

test('the action node can be used as an AI agent tool', () => {
	assert.equal(new AppReviewMonitor().description.usableAsTool, true);
});
