import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

import {
	ACTOR_ID,
	APIFY_API_URL,
	CREDENTIALS_NAME,
	DATASET_PAGE_SIZE,
	MAX_WAIT_MS,
	POLL_INTERVAL_MS,
	TERMINAL_RUN_STATUSES,
	WAIT_FOR_FINISH_SECS,
} from './constants';

export type ApifyContext = IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions;

export interface ActorRun {
	id: string;
	status: string;
	defaultDatasetId?: string;
	startedAt?: string;
	finishedAt?: string;
}

/** One review as written to the dataset by the Actor. */
export interface Review extends IDataObject {
	store?: string;
	appId?: string;
	country?: string;
	reviewId?: string;
	rating?: number | null;
	date?: string | null;
}

/** Input accepted by the Actor. Mirrors its input schema one to one. */
export interface ActorInput extends IDataObject {
	appStoreApps?: string[];
	googlePlayApps?: string[];
	country?: string;
	language?: string;
	maxReviewsPerApp?: number;
	sinceDays?: number;
	sinceDate?: string;
}

async function apifyApiRequest(
	this: ApifyContext,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `${APIFY_API_URL}${path}`,
		qs,
		json: true,
		headers: {
			// Lets Apify attribute the run to n8n, the same way their own node does.
			'x-apify-integration-platform': 'n8n',
		},
	};

	if (body !== undefined && method !== 'GET') {
		options.body = body;
	}

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIALS_NAME,
			options,
		)) as IDataObject;
	} catch (error) {
		// Wrapping an error that is already a NodeApiError would bury its message.
		throw error instanceof NodeApiError
			? error
			: new NodeApiError(this.getNode(), error as JsonObject);
	}
}

/** Removes empty values so the Actor falls back to its own defaults. */
export function buildActorInput(input: ActorInput): ActorInput {
	const cleaned: ActorInput = {};

	for (const [key, value] of Object.entries(input)) {
		if (value === undefined || value === null || value === '') continue;
		if (Array.isArray(value) && value.length === 0) continue;
		(cleaned as IDataObject)[key] = value;
	}

	return cleaned;
}

/** Stable key of a review, used to tell reviews already seen from new ones. */
export function reviewKey(review: Review): string {
	return [review.store, review.appId, review.country, review.reviewId].join(':');
}

/** Newest first, so a capped result keeps the most recent reviews. */
export function sortNewestFirst(reviews: Review[]): Review[] {
	return [...reviews].sort((a, b) => {
		const left = a.date ? Date.parse(a.date) : 0;
		const right = b.date ? Date.parse(b.date) : 0;
		return (Number.isNaN(right) ? 0 : right) - (Number.isNaN(left) ? 0 : left);
	});
}

async function readDataset(this: ApifyContext, datasetId: string): Promise<Review[]> {
	const items: Review[] = [];
	let offset = 0;

	while (true) {
		const page = (await apifyApiRequest.call(this, 'GET', `/v2/datasets/${datasetId}/items`, undefined, {
			format: 'json',
			offset,
			limit: DATASET_PAGE_SIZE,
		})) as unknown as Review[];

		if (!Array.isArray(page) || page.length === 0) break;

		items.push(...page);
		if (page.length < DATASET_PAGE_SIZE) break;
		offset += page.length;
	}

	return items;
}

/**
 * Starts the Actor, waits for it to finish and returns everything it collected.
 *
 * Every call is a billed Actor run on the user's own Apify account, so the
 * caller decides how much is fetched through the Actor input.
 */
export async function runActorAndGetReviews(
	this: ApifyContext,
	input: ActorInput,
	timeoutSecs?: number,
): Promise<Review[]> {
	if (
		(input.appStoreApps ?? []).length === 0 &&
		(input.googlePlayApps ?? []).length === 0
	) {
		throw new NodeOperationError(
			this.getNode(),
			'No apps to fetch',
			{
				description:
					'Add at least one App Store app or Google Play app before running this node.',
			},
		);
	}

	const qs: IDataObject = { waitForFinish: WAIT_FOR_FINISH_SECS };
	if (timeoutSecs) qs.timeout = timeoutSecs;

	const started = Date.now();
	const response = await apifyApiRequest.call(this, 'POST', `/v2/acts/${ACTOR_ID}/runs`, input, qs);
	let run = response.data as unknown as ActorRun;

	while (!TERMINAL_RUN_STATUSES.includes(run.status)) {
		if (Date.now() - started > MAX_WAIT_MS) {
			throw new NodeApiError(this.getNode(), {
				message: `Timed out after ${Math.round((Date.now() - started) / 1000)}s waiting for run ${run.id}`,
				description: `Its last known status was ${run.status}. Open the run in the Apify console to see what happened.`,
			});
		}

		await sleep(POLL_INTERVAL_MS);
		const polled = await apifyApiRequest.call(this, 'GET', `/v2/actor-runs/${run.id}`);
		run = polled.data as unknown as ActorRun;
	}

	if (run.status !== 'SUCCEEDED') {
		throw new NodeApiError(this.getNode(), {
			message: `The App Review Monitor run finished with status ${run.status}`,
			description: `Open https://console.apify.com/actors/runs/${run.id} to see the run log.`,
		});
	}

	if (!run.defaultDatasetId) {
		throw new NodeApiError(this.getNode(), {
			message: `Run ${run.id} did not produce a dataset`,
		});
	}

	return await readDataset.call(this, run.defaultDatasetId);
}
