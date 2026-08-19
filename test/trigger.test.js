'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
	AppReviewMonitorTrigger,
} = require('../dist/nodes/AppReviewMonitor/AppReviewMonitorTrigger.node.js');
const { makeApi, makePollContext, review } = require('./helpers');

const trigger = new AppReviewMonitorTrigger();

const baseParams = {
	appStoreApps: ['443904275'],
	googlePlayApps: [],
	country: 'jp',
	language: 'ja',
	maxReviewsPerApp: 100,
	lookBackDays: 1,
	options: {},
};

function runOnce({ items, staticData = {}, params = baseParams, mode = 'trigger' }) {
	const api = makeApi({ items });
	const ctx = makePollContext({ params, api, staticData, mode });
	return { ctx, api, result: trigger.poll.call(ctx) };
}

test('sends the look back window as sinceDays', async () => {
	const { api, result } = runOnce({ items: [review()], params: { ...baseParams, lookBackDays: 3 } });
	await result;

	assert.equal(api.calls[0].body.sinceDays, 3);
});

test('the first poll only remembers what exists, it does not replay it', async () => {
	const staticData = {};
	const { result } = runOnce({ items: [review({ reviewId: 'a' })], staticData });

	assert.equal(await result, null);
	assert.deepEqual(staticData.seenReviewKeys, ['appstore:443904275:jp:a']);
});

test('later polls emit only reviews that were not seen before', async () => {
	const staticData = { seenReviewKeys: ['appstore:443904275:jp:a'] };
	const { result } = runOnce({
		items: [review({ reviewId: 'a' }), review({ reviewId: 'b', date: '2026-08-19T00:00:00Z' })],
		staticData,
	});

	const emitted = await result;

	assert.equal(emitted[0].length, 1);
	assert.equal(emitted[0][0].json.reviewId, 'b');
	assert.equal(staticData.seenReviewKeys.length, 2, 'no duplicate keys are stored');
});

test('a poll with nothing new does not start the workflow', async () => {
	const staticData = { seenReviewKeys: ['appstore:443904275:jp:a'] };
	const { result } = runOnce({ items: [review({ reviewId: 'a' })], staticData });

	assert.equal(await result, null);
});

test('the same review in two countries counts as two reviews', async () => {
	const staticData = { seenReviewKeys: ['appstore:443904275:jp:a'] };
	const { result } = runOnce({
		items: [review({ reviewId: 'a', country: 'us' })],
		staticData,
	});

	const emitted = await result;
	assert.equal(emitted[0].length, 1);
});

test('emit on first poll option replays what it finds', async () => {
	const staticData = {};
	const { result } = runOnce({
		items: [review({ reviewId: 'a' })],
		staticData,
		params: { ...baseParams, options: { emitOnFirstPoll: true } },
	});

	const emitted = await result;
	assert.equal(emitted[0].length, 1);
});

test('a manual test fetch shows data without consuming it', async () => {
	const staticData = {};
	const { result } = runOnce({ items: [review({ reviewId: 'a' })], staticData, mode: 'manual' });

	const emitted = await result;

	assert.equal(emitted[0].length, 1);
	assert.deepEqual(staticData, {}, 'a test run must not hide reviews from the next real poll');
});

test('a manual test fetch that finds nothing explains why', async () => {
	const { result } = runOnce({ items: [], mode: 'manual' });

	await assert.rejects(result, /No reviews found/);
});

test('the remembered list stays bounded', async () => {
	const staticData = {
		seenReviewKeys: Array.from({ length: 5000 }, (_, index) => `old:${index}`),
	};
	const { result } = runOnce({ items: [review({ reviewId: 'new' })], staticData });

	await result;

	assert.equal(staticData.seenReviewKeys.length, 5000);
	assert.equal(staticData.seenReviewKeys[0], 'appstore:443904275:jp:new');
});
