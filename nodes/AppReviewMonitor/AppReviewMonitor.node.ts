import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { appSelectionFields, runTimeoutOption } from './shared/descriptions';
import type { ActorInput, Review } from './shared/transport';
import { buildActorInput, runActorAndGetReviews, sortNewestFirst } from './shared/transport';

/**
 * Programmatic style is required here: one execution starts an Actor run, waits
 * for it to reach a terminal status and then pages through the run's dataset.
 * Declarative routing cannot express those three dependent calls.
 */
export class AppReviewMonitor implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'App Review Monitor',
		name: 'appReviewMonitor',
		icon: {
			light: 'file:appReviewMonitor.svg',
			dark: 'file:appReviewMonitor.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Fetch App Store and Google Play reviews in one normalized stream',
		defaults: {
			name: 'App Review Monitor',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'appReviewMonitorApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Review',
						value: 'review',
					},
				],
				default: 'review',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['review'],
					},
				},
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get reviews of one or more apps',
						action: 'Get many reviews',
					},
				],
				default: 'getAll',
			},
			...appSelectionFields,
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'Only Reviews After Date',
						name: 'sinceDate',
						type: 'dateTime',
						default: '',
						description:
							'Keep only reviews newer than this fixed date. For repeated runs prefer "Only Reviews From Last N Days": a fixed date makes every later run fetch a wider range, which costs more.',
					},
					{
						displayName: 'Only Reviews From Last N Days',
						name: 'sinceDays',
						type: 'number',
						typeOptions: {
							minValue: 1,
							maxValue: 365,
						},
						default: 1,
						description:
							'Keep only reviews newer than N days ago. Takes priority over "Only Reviews After Date".',
					},
					runTimeoutOption,
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const options = this.getNodeParameter('options', i, {}) as {
					sinceDays?: number;
					sinceDate?: string;
					timeoutSecs?: number;
				};

				const input: ActorInput = buildActorInput({
					appStoreApps: this.getNodeParameter('appStoreApps', i, []) as string[],
					googlePlayApps: this.getNodeParameter('googlePlayApps', i, []) as string[],
					country: this.getNodeParameter('country', i, 'us') as string,
					language: this.getNodeParameter('language', i, 'en') as string,
					maxReviewsPerApp: this.getNodeParameter('maxReviewsPerApp', i, 100) as number,
					sinceDays: options.sinceDays,
					sinceDate: options.sinceDate,
				});

				const reviews: Review[] = await runActorAndGetReviews.call(
					this,
					input,
					options.timeoutSecs,
				);

				for (const review of sortNewestFirst(reviews)) {
					returnData.push({ json: review, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}

				// Errors raised by this node are already typed and carry a helpful
				// description, so only unexpected ones need wrapping.
				throw error instanceof NodeApiError || error instanceof NodeOperationError
					? error
					: new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
