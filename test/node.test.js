'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { AppReviewMonitor } = require('../dist/nodes/AppReviewMonitor/AppReviewMonitor.node.js');
const { makeApi, makeExecuteContext, review } = require('./helpers');

const node = new AppReviewMonitor();

const baseParams = {
	resource: 'review',
	operation: 'getAll',
	appStoreApps: ['443904275'],
	googlePlayApps: ['jp.naver.line.android'],
	country: 'jp',
	language: 'ja',
	maxReviewsPerApp: 100,
	options: {},
};

test('sends the configured fields to the Actor and returns its reviews', async () => {
	const items = [
		review({ reviewId: 'older', date: '2026-08-10T00:00:00Z' }),
		review({ reviewId: 'newer', date: '2026-08-18T00:00:00Z' }),
	];
	const api = makeApi({ items });
	const ctx = makeExecuteContext({ params: baseParams, api });

	const result = await node.execute.call(ctx);

	const start = api.calls[0];
	assert.equal(start.method, 'POST');
	assert.equal(start.url, 'https://api.apify.com/v2/acts/timber_timber~app-review-monitor/runs');
	assert.equal(start.credentialName, 'appReviewMonitorApi');
	assert.deepEqual(start.body, {
		appStoreApps: ['443904275'],
		googlePlayApps: ['jp.naver.line.android'],
		country: 'jp',
		language: 'ja',
		maxReviewsPerApp: 100,
	});
	assert.equal(start.qs.waitForFinish, 60);
	assert.equal(start.headers['x-apify-integration-platform'], 'n8n');

	assert.equal(result[0].length, 2);
	assert.equal(result[0][0].json.reviewId, 'newer', 'newest review comes first');
	assert.deepEqual(result[0][0].pairedItem, { item: 0 });
});

test('passes sinceDays, sinceDate and the run timeout through', async () => {
	const api = makeApi({ items: [review()] });
	const ctx = makeExecuteContext({
		params: {
			...baseParams,
			options: { sinceDays: 7, sinceDate: '2026-08-01T00:00:00Z', timeoutSecs: 900 },
		},
		api,
	});

	await node.execute.call(ctx);

	assert.equal(api.calls[0].body.sinceDays, 7);
	assert.equal(api.calls[0].body.sinceDate, '2026-08-01T00:00:00Z');
	assert.equal(api.calls[0].qs.timeout, 900);
});

test('drops empty fields so the Actor keeps its own defaults', async () => {
	const api = makeApi({ items: [review()] });
	const ctx = makeExecuteContext({
		params: { ...baseParams, googlePlayApps: [], language: '', options: {} },
		api,
	});

	await node.execute.call(ctx);

	assert.equal('googlePlayApps' in api.calls[0].body, false);
	assert.equal('language' in api.calls[0].body, false);
	assert.equal('sinceDays' in api.calls[0].body, false);
});

test('refuses to start a run when no app was given', async () => {
	const api = makeApi({ items: [] });
	const ctx = makeExecuteContext({
		params: { ...baseParams, appStoreApps: [], googlePlayApps: [] },
		api,
	});

	await assert.rejects(node.execute.call(ctx), /No apps to fetch/);
	assert.equal(api.calls.length, 0, 'no billed run is started');
});

test('reports a failed run with its status and console link', async () => {
	const api = makeApi({ runs: [{ id: 'run9', status: 'FAILED' }], items: [] });
	const ctx = makeExecuteContext({ params: baseParams, api });

	await assert.rejects(node.execute.call(ctx), (error) => {
		assert.match(error.message, /FAILED/);
		assert.match(JSON.stringify(error), /console\.apify\.com/);
		return true;
	});
});

test('waits for a run that is still going', async () => {
	const api = makeApi({
		runs: [
			{ id: 'run1', status: 'RUNNING' },
			{ id: 'run1', status: 'SUCCEEDED', defaultDatasetId: 'ds1' },
		],
		items: [review()],
	});
	const ctx = makeExecuteContext({ params: baseParams, api });

	const result = await node.execute.call(ctx);

	assert.equal(api.calls[1].url, 'https://api.apify.com/v2/actor-runs/run1');
	assert.equal(result[0].length, 1);
});

test('reads every page of the dataset', async () => {
	const items = Array.from({ length: 1003 }, (_, index) =>
		review({ reviewId: String(index), date: '2026-08-18T00:00:00Z' }),
	);
	const api = makeApi({ items });
	const ctx = makeExecuteContext({ params: baseParams, api });

	const result = await node.execute.call(ctx);

	const datasetCalls = api.calls.filter((call) => call.url.includes('/datasets/'));
	assert.equal(datasetCalls.length, 2);
	assert.equal(datasetCalls[0].qs.offset, 0);
	assert.equal(datasetCalls[1].qs.offset, 1000);
	assert.equal(result[0].length, 1003);
});

test('continue on fail turns the error into an item instead of stopping', async () => {
	const api = makeApi({ runs: [{ id: 'run9', status: 'ABORTED' }], items: [] });
	const ctx = makeExecuteContext({ params: baseParams, api, continueOnFail: true });

	const result = await node.execute.call(ctx);

	assert.equal(result[0].length, 1);
	assert.match(result[0][0].json.error, /ABORTED/);
});

test('runs once per incoming item and keeps the item link', async () => {
	const api = makeApi({
		runs: [
			{ id: 'a', status: 'SUCCEEDED', defaultDatasetId: 'ds1' },
			{ id: 'b', status: 'SUCCEEDED', defaultDatasetId: 'ds1' },
		],
		items: [review()],
	});
	const ctx = makeExecuteContext({ params: baseParams, api, inputItems: 2 });

	const result = await node.execute.call(ctx);

	assert.equal(api.calls.filter((call) => call.method === 'POST').length, 2);
	assert.deepEqual(
		result[0].map((item) => item.pairedItem.item),
		[0, 1],
	);
});
