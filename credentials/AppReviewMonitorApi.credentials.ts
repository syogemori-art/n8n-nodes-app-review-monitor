import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class AppReviewMonitorApi implements ICredentialType {
	name = 'appReviewMonitorApi';

	displayName = 'App Review Monitor (Apify) API';

	icon: Icon = {
		light: 'file:../nodes/AppReviewMonitor/appReviewMonitor.svg',
		dark: 'file:../nodes/AppReviewMonitor/appReviewMonitor.dark.svg',
	};

	documentationUrl =
		'https://github.com/syogemori-art/n8n-nodes-app-review-monitor?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Personal API token of your Apify account. Create one for free at https://console.apify.com/settings/integrations. Reviews are fetched by the App Review Monitor Actor, which runs on your own Apify account.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.apify.com',
			url: '/v2/users/me',
		},
	};
}
