import type { INodeProperties } from 'n8n-workflow';

/**
 * Fields both the action node and the trigger node show. They map one to one
 * onto the Actor input, so the two nodes always behave the same way.
 */
export const appSelectionFields: INodeProperties[] = [
	{
		displayName: 'App Store Apps',
		name: 'appStoreApps',
		type: 'string',
		typeOptions: {
			multipleValues: true,
			multipleValueButtonText: 'Add App Store App',
		},
		default: [],
		placeholder: '443904275',
		description:
			'Apple App Store apps to fetch. Each entry is either a numeric app ID (443904275) or a full store URL (https://apps.apple.com/jp/app/line/id443904275).',
	},
	{
		displayName: 'Google Play Apps',
		name: 'googlePlayApps',
		type: 'string',
		typeOptions: {
			multipleValues: true,
			multipleValueButtonText: 'Add Google Play App',
		},
		default: [],
		placeholder: 'jp.naver.line.android',
		// The linter uppercases a bare "id", which would corrupt the example URL below.
		// eslint-disable-next-line n8n-nodes-base/node-param-description-miscased-id
		description:
			'Google Play apps to fetch. Each entry is either a package name (jp.naver.line.android) or a full store URL (https://play.google.com/store/apps/details?id=jp.naver.line.android).',
	},
	{
		displayName: 'Country',
		name: 'country',
		type: 'string',
		default: 'us',
		placeholder: 'us',
		description:
			'Two-letter country code of the store front to read, such as us, jp or de. Applies to both stores.',
	},
	{
		displayName: 'Language',
		name: 'language',
		type: 'string',
		default: 'en',
		placeholder: 'en',
		description:
			'Two-letter language code for Google Play reviews, such as en or ja. App Store reviews follow the country instead.',
	},
	{
		displayName: 'Max Reviews per App',
		name: 'maxReviewsPerApp',
		type: 'number',
		typeOptions: {
			minValue: 1,
			maxValue: 5000,
		},
		default: 100,
		description:
			'Upper limit of reviews fetched per app and store. The App Store only serves about 500 recent reviews per app.',
	},
];

/** Advanced run settings, offered by both nodes. */
export const runTimeoutOption: INodeProperties = {
	displayName: 'Run Timeout (Seconds)',
	name: 'timeoutSecs',
	type: 'number',
	typeOptions: {
		minValue: 30,
	},
	default: 300,
	description: 'How long the underlying Actor run may take before it is aborted',
};
