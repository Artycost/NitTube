export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const THEMES: Theme[] = ['light', 'dark', 'system'];

class ThemeStore {
	current = $state<Theme>('system');
	resolved = $state<ResolvedTheme>('dark');
	initialized = $state(false);

	private media: MediaQueryList | null = null;
	private hasStoredTheme = false;
	private onChange = () => {
		if (this.current === 'system') this.resolveTheme();
	};

	constructor() {
		if (typeof window !== 'undefined') this.init();
	}

	init() {
		if (this.initialized || typeof window === 'undefined') return;

		const stored = localStorage.getItem('theme') as Theme | null;
		if (THEMES.includes(stored as Theme)) {
			this.current = stored as Theme;
			this.hasStoredTheme = true;
		}

		this.media = window.matchMedia('(prefers-color-scheme: dark)');
		this.media.addEventListener('change', this.onChange);
		this.resolveTheme();
		this.initialized = true;
	}

	/** Синхронизация с темой, сохранённой на сервере (для вошедшего пользователя). */
	sync(theme: unknown) {
		if (!THEMES.includes(theme as Theme)) return;
		// Если на этом устройстве тема уже выбрана, серверное значение её не перебивает:
		// иначе после гидратации страница заметно мигает.
		if (this.hasStoredTheme) return;
		this.current = theme as Theme;
		this.hasStoredTheme = true;
		if (typeof window !== 'undefined') this.resolveTheme();
	}

	resolveTheme() {
		if (typeof window === 'undefined') return;
		this.resolved =
			this.current === 'system'
				? window.matchMedia('(prefers-color-scheme: dark)').matches
					? 'dark'
					: 'light'
				: this.current;
		this.applyTheme();
	}

	applyTheme() {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		root.classList.toggle('dark', this.resolved === 'dark');
		root.classList.toggle('light', this.resolved === 'light');
		root.style.colorScheme = this.resolved;
		try {
			localStorage.setItem('theme', this.current);
		} catch {
			// приватный режим — просто не сохраняем
		}

		const colorMeta = document.querySelector('meta[name="theme-color"]');
		colorMeta?.setAttribute('content', this.resolved === 'dark' ? '#0a0a0b' : '#ffffff');
		const schemeMeta = document.querySelector('meta[name="color-scheme"]');
		schemeMeta?.setAttribute('content', this.resolved);
	}

	setTheme(theme: Theme) {
		if (!THEMES.includes(theme)) return;
		this.current = theme;
		this.hasStoredTheme = true;
		this.resolveTheme();
	}

	toggle() {
		const next = THEMES[(THEMES.indexOf(this.current) + 1) % THEMES.length];
		this.setTheme(next);
	}
}

export const themeStore = new ThemeStore();
