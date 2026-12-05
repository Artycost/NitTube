export const SETTINGS_GROUPS = [
	{
		id: 'activity',
		title: 'Активность',
		hint: 'История, лайки и подписки',
		icon: 'history'
	},
	{
		id: 'publications',
		title: 'Управление публикациями',
		hint: 'Видео, Shorts и трансляции',
		icon: 'film'
	},
	{
		id: 'preferences',
		title: 'Предпочитаемый контент',
		hint: 'Категории, музыка и автозапуск',
		icon: 'sparkles'
	},
	{
		id: 'live',
		title: 'ЭФИР',
		hint: 'Трансляции и напоминания',
		icon: 'radio'
	},
	{
		id: 'notifications',
		title: 'Уведомления',
		hint: 'Push, события и входящие',
		icon: 'bell'
	},
	{
		id: 'wellbeing',
		title: 'Время и благополучие',
		hint: 'Лимит просмотра и перерывы',
		icon: 'clock'
	},
	{
		id: 'family',
		title: 'Привязка аккаунтов семьи',
		hint: 'Коды приглашений и подтверждения',
		icon: 'users'
	},
	{
		id: 'account',
		title: 'Аккаунт',
		hint: 'Данные, ключ входа и пароль',
		icon: 'user'
	},
	{
		id: 'security',
		title: 'Безопасность и разрешения',
		hint: 'Вход, сеансы и защита',
		icon: 'lock'
	},
	{
		id: 'share',
		title: 'Поделиться профилем',
		hint: 'Ссылка, QR-код и приглашения',
		icon: 'share'
	},
	{
		id: 'visibility',
		title: 'Видимость',
		hint: 'Приватность и блокировки',
		icon: 'eye'
	},
	{
		id: 'interactions',
		title: 'Взаимодействия',
		hint: 'Комментарии, загрузки и зрители',
		icon: 'message'
	},
	{
		id: 'display',
		title: 'Контент и отображение',
		hint: 'Музыка, сообщения и аудитория',
		icon: 'monitor'
	},
	{
		id: 'cache',
		title: 'Кэш и мобильный трафик',
		hint: 'Видео офлайн и экономия',
		icon: 'database'
	},
	{
		id: 'support',
		title: 'Поддержка и справка',
		hint: 'Помощь, конфиденциальность и правила',
		icon: 'help'
	},
	{
		id: 'signin',
		title: 'Вход в аккаунт',
		hint: 'Сменить аккаунт или выйти',
		icon: 'login'
	}
] as const;

export type SettingsGroupId = (typeof SETTINGS_GROUPS)[number]['id'];

export const SETTINGS_GROUP_TITLES: Record<SettingsGroupId, string> = Object.fromEntries(
	SETTINGS_GROUPS.map((group) => [group.id, group.title])
) as Record<SettingsGroupId, string>;
