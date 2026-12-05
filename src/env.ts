import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	ORIGIN: {
		description: 'The app origin (base URL), e.g. `http://localhost:5173`.'
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign tokens. For production use 32 characters generated with high entropy. See [Better Auth installation](https://www.better-auth.com/docs/installation).'
	},
	ADMIN_USER_IDS: {
		description: 'Comma-separated internal user IDs allowed to administer the site.',
		schema: (value) => value ?? ''
	},
	GOOGLE_CLIENT_ID: {
		description: 'Google OAuth client ID for sign in with Google.'
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Google OAuth client secret for sign in with Google.'
	}
});
