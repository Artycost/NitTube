import { json } from '@sveltejs/kit';
import QRCode from 'qrcode';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	const target = `${url.origin}/channel/${locals.user.id}`;
	const svg = await QRCode.toString(target, {
		type: 'svg',
		margin: 1,
		width: 320,
		errorCorrectionLevel: 'M',
		color: { dark: '#000000ff', light: '#ffffffff' }
	});

	return json({ svg, url: target });
};
