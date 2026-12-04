export type AppSettings = {
	theme: 'light' | 'dark' | 'system';
	notifications: boolean;
	dailyLimit: number;
	familyLinking: boolean;
	securityAlerts: boolean;
	profileSharing: boolean;
	privateAccount: boolean;
	showHistory: boolean;
	comments: boolean;
	mentions: boolean;
	downloads: boolean;
	compact: boolean;
	autoplay: boolean;
	music: boolean;
};

export const defaultAppSettings: AppSettings = {
	theme: 'system',
	notifications: true,
	dailyLimit: 0,
	familyLinking: false,
	securityAlerts: true,
	profileSharing: true,
	privateAccount: false,
	showHistory: true,
	comments: true,
	mentions: true,
	downloads: true,
	compact: false,
	autoplay: true,
	music: true
};

class SettingsStore {
	values = $state<AppSettings>({ ...defaultAppSettings });

	sync(next?: Partial<AppSettings> | null) {
		if (!next) return;
		this.values = { ...defaultAppSettings, ...next };
	}
}

export const settingsStore = new SettingsStore();
