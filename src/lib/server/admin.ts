import { ADMIN_USER_IDS } from '$app/env/private';

const ADMIN_IDS = new Set(
	ADMIN_USER_IDS.split(',')
		.map((id) => id.trim())
		.filter(Boolean)
);

export function isAdmin(userId?: string | null): boolean {
	return ADMIN_IDS.has(userId ?? '');
}
