import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { startRtmpServer } from '#lib/server/rtmp';

startRtmpServer();
import { db } from '#lib/server/db';
import { siteVisits } from '#lib/server/db/schema';
import { randomUUID } from 'node:crypto';

const handleBetterAuth: Handle = async ({ event, resolve }) => {
	const session = await auth.api.getSession({ headers: event.request.headers });

	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	const path = event.url.pathname;
	if (!path.startsWith('/api') && !path.startsWith('/media') && !path.startsWith('/__')) {
		db.insert(siteVisits)
			.values({ id: randomUUID(), userId: event.locals.user?.id ?? null, path })
			.run()
			.catch(() => {});
	}

	const response = await svelteKitHandler({ event, resolve, auth, building });
	const secured = new Response(response.body, response);
	secured.headers.set('X-Frame-Options', 'DENY');
	const csp = secured.headers.get('Content-Security-Policy');
	secured.headers.set('Content-Security-Policy', csp ? `${csp}; frame-ancestors 'none'` : "frame-ancestors 'none'");
	secured.headers.set('X-Content-Type-Options', 'nosniff');
	if (path.startsWith('/media/') || path.startsWith('/api/videos/') || path.startsWith('/api/comments/') || path.startsWith('/watch/')) {
		secured.headers.set('Cache-Control', 'private, no-store');
	}
	return secured;
};

export const handle: Handle = handleBetterAuth;
