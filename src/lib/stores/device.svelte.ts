export type DeviceType = 'mobile' | 'tablet' | 'desktop';
export type DeviceOs = 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'other';
export type DeviceBrowser = 'chrome' | 'safari' | 'firefox' | 'edge' | 'opera' | 'other';

export type DeviceSnapshot = {
	type: DeviceType;
	os: DeviceOs;
	browser: DeviceBrowser;
	touch: boolean;
	width: number;
	height: number;
	pixelRatio: number;
	reducedMotion: boolean;
};

function detect(): DeviceSnapshot {
	if (typeof window === 'undefined') {
		return {
			type: 'desktop',
			os: 'other',
			browser: 'other',
			touch: false,
			width: 0,
			height: 0,
			pixelRatio: 1,
			reducedMotion: false
		};
	}

	const ua = navigator.userAgent;
	const width = window.innerWidth;
	const height = window.innerHeight;
	const maxTouchPoints = navigator.maxTouchPoints ?? 0;
	const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
	const touch = maxTouchPoints > 0 || coarsePointer;

	const iPad =
		/iPad/.test(ua) || (navigator.platform === 'MacIntel' && maxTouchPoints > 1);
	const android = /Android/i.test(ua);
	const androidTablet = android && !/Mobile/i.test(ua);
	const phoneUa =
		/iPhone|iPod|Windows Phone|IEMobile|Opera Mini/i.test(ua) ||
		(android && /Mobile/i.test(ua));
	const tablet =
		iPad || androidTablet || (coarsePointer && !phoneUa && width >= 768 && width < 1200);
	const mobile = !tablet && (phoneUa || (coarsePointer && width < 768));

	const type: DeviceType = tablet ? 'tablet' : mobile ? 'mobile' : 'desktop';

	const os: DeviceOs = iPad || /iPhone|iPod/.test(ua)
		? 'ios'
		: android
			? 'android'
			: /Windows/i.test(ua)
				? 'windows'
				: /Mac OS X|Macintosh/i.test(ua)
					? 'macos'
					: /Linux|X11/i.test(ua)
						? 'linux'
						: 'other';

	const browser: DeviceBrowser = /Edg\//.test(ua)
		? 'edge'
		: /OPR\/|Opera/i.test(ua)
			? 'opera'
			: /Firefox\/|FxiOS/.test(ua)
				? 'firefox'
				: /Chrome\/|CriOS/.test(ua)
					? 'chrome'
					: /Safari\//.test(ua)
						? 'safari'
						: 'other';

	return {
		type,
		os,
		browser,
		touch,
		width,
		height,
		pixelRatio: window.devicePixelRatio || 1,
		reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
	};
}

class DeviceStore {
	type = $state<DeviceType>('desktop');
	os = $state<DeviceOs>('other');
	browser = $state<DeviceBrowser>('other');
	touch = $state(false);
	width = $state(0);
	height = $state(0);
	pixelRatio = $state(1);
	reducedMotion = $state(false);
	initialized = $state(false);

	private frame = 0;
	private pointerQuery: MediaQueryList | null = null;
	private motionQuery: MediaQueryList | null = null;

	get isMobile() {
		return this.type === 'mobile';
	}

	get isTablet() {
		return this.type === 'tablet';
	}

	get isDesktop() {
		return this.type === 'desktop';
	}

	init() {
		if (this.initialized || typeof window === 'undefined') return;

		this.initialized = true;
		this.update();
		window.addEventListener('resize', this.schedule, { passive: true });
		window.addEventListener('orientationchange', this.schedule);
		this.pointerQuery = window.matchMedia('(pointer: coarse)');
		this.pointerQuery.addEventListener('change', this.schedule);
		this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		this.motionQuery.addEventListener('change', this.schedule);
	}

	destroy() {
		if (!this.initialized || typeof window === 'undefined') return;

		this.initialized = false;
		window.removeEventListener('resize', this.schedule);
		window.removeEventListener('orientationchange', this.schedule);
		this.pointerQuery?.removeEventListener('change', this.schedule);
		this.motionQuery?.removeEventListener('change', this.schedule);
		this.pointerQuery = null;
		this.motionQuery = null;
		if (this.frame) window.cancelAnimationFrame(this.frame);
		this.frame = 0;
	}

	update() {
		if (typeof window === 'undefined') return;

		const next = detect();
		this.type = next.type;
		this.os = next.os;
		this.browser = next.browser;
		this.touch = next.touch;
		this.width = next.width;
		this.height = next.height;
		this.pixelRatio = next.pixelRatio;
		this.reducedMotion = next.reducedMotion;

		// CSS-хуки для точечной адаптации под телефон/планшет/ПК.
		const root = document.documentElement;
		root.dataset.device = next.type;
		root.dataset.os = next.os;
		root.dataset.touch = next.touch ? 'true' : 'false';
	}

	private schedule = () => {
		if (this.frame || typeof window === 'undefined') return;
		this.frame = window.requestAnimationFrame(() => {
			this.frame = 0;
			this.update();
		});
	};
}

export const deviceStore = new DeviceStore();
