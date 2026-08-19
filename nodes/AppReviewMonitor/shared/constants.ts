/** Base URL of the Apify API. */
export const APIFY_API_URL = 'https://api.apify.com';

/**
 * The Actor this node is a front end for. It fetches App Store and Google Play
 * reviews and writes them to its default dataset.
 * https://apify.com/timber_timber/app-review-monitor
 */
export const ACTOR_ID = 'timber_timber~app-review-monitor';

/** Name of the credential type both nodes in this package use. */
export const CREDENTIALS_NAME = 'appReviewMonitorApi';

/** Run statuses that mean the run will not change any more. */
export const TERMINAL_RUN_STATUSES = ['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED'];

/** How long the API call itself may block while waiting for the run (Apify caps this at 60s). */
export const WAIT_FOR_FINISH_SECS = 60;

/** Delay between run status polls once the blocking wait has elapsed. */
export const POLL_INTERVAL_MS = 2000;

/** Hard stop for waiting on a single run, so a stuck run cannot hang a workflow forever. */
export const MAX_WAIT_MS = 60 * 60 * 1000;

/** Page size used when reading the run's dataset. */
export const DATASET_PAGE_SIZE = 1000;

/** Upper bound of review keys kept in the trigger's static data, to keep it small. */
export const MAX_REMEMBERED_REVIEWS = 5000;
