'use strict';

const NODE = {
	id: 'test-node',
	name: 'App Review Monitor',
	type: 'n8n-nodes-app-review-monitor.appReviewMonitor',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

/**
 * Builds a fake Apify API. Every call is recorded so tests can assert on the
 * exact requests the node makes.
 */
function makeApi({ runs = [{ id: 'run1', status: 'SUCCEEDED', defaultDatasetId: 'ds1' }], items = [] } = {}) {
	const calls = [];
	const queue = [...runs];

	const request = async (credentialName, options) => {
		calls.push({ credentialName, ...options });

		if (options.url.endsWith('/runs') && options.method === 'POST') {
			return { data: queue.shift() };
		}

		if (options.url.includes('/actor-runs/')) {
			return { data: queue.shift() };
		}

		if (options.url.includes('/datasets/')) {
			const { offset = 0, limit = 1000 } = options.qs ?? {};
			return items.slice(offset, offset + limit);
		}

		throw new Error(`unexpected request: ${options.method} ${options.url}`);
	};

	return { calls, request };
}

function makeExecuteContext({ params = {}, api, inputItems = 1, continueOnFail = false }) {
	return {
		calls: api.calls,
		getInputData: () => Array.from({ length: inputItems }, () => ({ json: {} })),
		getNode: () => NODE,
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name, _itemIndex, fallback) =>
			name in params ? params[name] : fallback,
		helpers: {
			httpRequestWithAuthentication: api.request,
		},
	};
}

function makePollContext({ params = {}, api, mode = 'trigger', staticData = {} }) {
	return {
		calls: api.calls,
		staticData,
		getNode: () => NODE,
		getMode: () => mode,
		getWorkflowStaticData: () => staticData,
		getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
		helpers: {
			httpRequestWithAuthentication: api.request,
		},
	};
}

function review(overrides = {}) {
	return {
		store: 'appstore',
		appId: '443904275',
		country: 'jp',
		reviewId: '1',
		rating: 5,
		text: 'Great',
		date: '2026-08-18T10:00:00Z',
		...overrides,
	};
}

module.exports = { makeApi, makeExecuteContext, makePollContext, review, NODE };
