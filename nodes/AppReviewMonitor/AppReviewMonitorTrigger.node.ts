import type {
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { MAX_REMEMBERED_REVIEWS } from './shared/constants';
import { appSelectionFields, runTimeoutOption } from './shared/descriptions';
import type { ActorInput, Review } from './shared/transport';
import {
	buildActorInput,
	reviewKey,
	runActorAndGetReviews,
	sortNewestFirst,
} from './shared/transport';

interface TriggerStaticData {
	seenReviewKeys?: string[];
}

export class AppReviewMonitorTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'App Review Monitor Trigger',
		name: 'appReviewMonitorTrigger',
		icon: {
			light: 'file:appReviewMonitor.svg',
			dark: 'file:appReviewMonitor.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '=New reviews from the last {{$parameter["lookBackDays"]}}d ({{$parameter["country"]}})',
		description: 'Starts the workflow when an app gets a new App Store or Google Play review',
		defaults: {
			name: 'App Review Monitor Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'appReviewMonitorApi',
				required: true,
			},
		],
		properties: [
			...appSelectionFields,
			{
				displayName: 'Look Back (Days)',
				name: 'lookBackDays',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 365,
				},
				default: 1,
				description:
					'How far back each poll looks for reviews. Keep this just wide enough to cover the gap between two polls: every poll is a billed Actor run, and a wider window means more reviews fetched and paid for.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'Emit Existing Reviews on First Poll',
						name: 'emitOnFirstPoll',
						type: 'boolean',
						default: false,
						description:
							'Whether the first poll after activating the workflow should emit the reviews it finds. Off by default so activating a workflow does not replay reviews you already know about.',
					},
					runTimeoutOption,
				],
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const staticData = this.getWorkflowStaticData('node') as TriggerStaticData;
		const isManualRun = this.getMode() === 'manual';

		const options = this.getNodeParameter('options', {}) as {
			emitOnFirstPoll?: boolean;
			timeoutSecs?: number;
		};

		const input: ActorInput = buildActorInput({
			appStoreApps: this.getNodeParameter('appStoreApps', []) as string[],
			googlePlayApps: this.getNodeParameter('googlePlayApps', []) as string[],
			country: this.getNodeParameter('country', 'us') as string,
			language: this.getNodeParameter('language', 'en') as string,
			maxReviewsPerApp: this.getNodeParameter('maxReviewsPerApp', 100) as number,
			sinceDays: this.getNodeParameter('lookBackDays', 1) as number,
		});

		const reviews: Review[] = sortNewestFirst(
			await runActorAndGetReviews.call(this, input, options.timeoutSecs),
		);

		// A manual "fetch test event" must not consume the memory of what was
		// already emitted, otherwise the next real poll would skip those reviews.
		if (isManualRun) {
			if (reviews.length === 0) {
				throw new NodeOperationError(
					this.getNode(),
					'No reviews found for the current settings',
					{
						description:
							'The apps have no reviews inside the look back window. Increase "Look Back (Days)" or check the app IDs and country.',
					},
				);
			}

			return [reviews.map((review) => ({ json: review }))];
		}

		const isFirstPoll = staticData.seenReviewKeys === undefined;
		const alreadySeen = new Set(staticData.seenReviewKeys ?? []);
		const newReviews = reviews.filter((review) => !alreadySeen.has(reviewKey(review)));

		staticData.seenReviewKeys = [
			...new Set([...reviews.map(reviewKey), ...(staticData.seenReviewKeys ?? [])]),
		].slice(0, MAX_REMEMBERED_REVIEWS);

		if (isFirstPoll && !options.emitOnFirstPoll) return null;
		if (newReviews.length === 0) return null;

		return [newReviews.map((review) => ({ json: review }))];
	}
}
