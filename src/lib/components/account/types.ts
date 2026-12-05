export type VisibilityScope = 'everyone' | 'followers' | 'only_me';
export type AgeRestriction = 'all' | '16' | '18';

export type HubProfile = {
	id: string;
	name: string;
	username: string;
	email: string;
	bio: string;
	image: string;
	banner: string;
	verified: boolean;
};

export type HubSettings = {
	theme: 'light' | 'dark' | 'system';
	notifications: boolean;
	dailyLimit: number;
	familyLinking: boolean;
	securityAlerts: boolean;
	profileSharing: boolean;
	twoFactor: boolean;
	privateAccount: boolean;
	showHistory: boolean;
	comments: boolean;
	mentions: boolean;
	downloads: boolean;
	reuseContent: boolean;
	showProfileOnLinks: boolean;
	showViewers: boolean;
	subscriptionsVisibility: VisibilityScope;
	likedVisibility: VisibilityScope;
	compact: boolean;
	autoplay: boolean;
	music: boolean;
	messages: boolean;
	saveData: boolean;
	ageRestriction: AgeRestriction;
	liveNotifications: boolean;
	loginKey: string;
};

export type HubVideo = {
	id: string;
	title: string;
	thumbnail: string | null;
	isShort: boolean;
	watchedAt: string | null;
};

export type HubChannel = {
	id: string;
	name: string;
	image: string | null;
	viewedAt: string | null;
};

export type HubActivity = {
	videos: HubVideo[];
	channels: HubChannel[];
	visitors: HubChannel[];
};

export type HubBlocked = {
	id: string;
	name: string;
	image: string | null;
	blockedAt: string | null;
};

export type HubMonetization = {
	connected: boolean;
	balance: number;
	available: number;
	currency: string;
	reason: string;
};

export type HubPublications = {
	total: number;
	public: number;
	private: number;
	unlisted: number;
	shorts: number;
};

export type HubOverview = {
	profile: HubProfile;
	settings: HubSettings;
	blocked: HubBlocked[];
	activity: HubActivity;
	monetization: HubMonetization;
	publications: HubPublications;
	sessionCount: number;
	offlineLimit: number;
};
