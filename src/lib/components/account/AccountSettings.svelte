<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import { clearOfflineVideos, formatBytes, getOfflineBytes } from '#lib/offline';
	import { SETTINGS_GROUPS, type SettingsGroupId } from './settings-groups';
	import type {
		AgeRestriction,
		HubActivity,
		HubBlocked,
		HubProfile,
		HubPublications,
		HubSettings,
		VisibilityScope
	} from './types';

	type Props = {
		profile: HubProfile;
		settings: HubSettings;
		blocked: HubBlocked[];
		activity: HubActivity;
		publications: HubPublications;
		sessionCount: number;
		group: SettingsGroupId | null;
		offlineCount: number;
		onGroup: (group: SettingsGroupId | null) => void;
		onUpdate: <K extends keyof HubSettings>(key: K, value: HubSettings[K]) => void | Promise<void>;
		onUnblock: (id: string) => void | Promise<void>;
		onOpenOffline: () => void;
		onOpenQr: () => void;
		onNavigate: (href: string) => void;
		onOfflineCount: (count: number) => void;
	};

	let {
		profile,
		settings,
		blocked,
		activity,
		publications,
		sessionCount,
		group,
		offlineCount,
		onGroup,
		onUpdate,
		onUnblock,
		onOpenOffline,
		onOpenQr,
		onNavigate,
		onOfflineCount
	}: Props = $props();

	const handle = $derived(
		profile.username ? `@${profile.username}` : profile.email || 'без юзернейма'
	);
	const displayLoginKey = $derived(
		settings.loginKey ? settings.loginKey : '••••-••••-••••-••••'
	);

	let revealKey = $state(false);
	let copiedKey = $state(false);
	let copiedLink = $state(false);

	let passwordOpen = $state(false);
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let passwordSaving = $state(false);
	let passwordMessage = $state('');
	let passwordError = $state('');

	let activityCleared = $state(false);
	let activityConfirm = $state(false);
	let clearingActivity = $state(false);

	let revoking = $state(false);
	let sessionsMessage = $state('');

	let familyCode = $state('');
	let familyInput = $state('');
	let familyConfirm = $state('');
	let familyPending = $state<string[]>([]);

	let legal = $state<'terms' | 'privacy' | null>(null);

	let deactivateOpen = $state(false);
	let deactivating = $state(false);
	let deleteOpen = $state(false);
	let deleteConfirm = $state('');
	let deletePassword = $state('');
	let deleting = $state(false);
	let deleteError = $state('');

	let clearCacheConfirm = $state(false);
	let cacheMessage = $state('');
	let offlineBytes = $state(0);

	const themeOptions: { value: HubSettings['theme']; label: string; icon: 'sun' | 'moon' | 'monitor' }[] = [
		{ value: 'light', label: 'Светлая', icon: 'sun' },
		{ value: 'dark', label: 'Тёмная', icon: 'moon' },
		{ value: 'system', label: 'Системная', icon: 'monitor' }
	];

	const visibilityOptions: { value: VisibilityScope; label: string }[] = [
		{ value: 'everyone', label: 'Все' },
		{ value: 'followers', label: 'Подписчики' },
		{ value: 'only_me', label: 'Только я' }
	];

	const ageOptions: { value: AgeRestriction; label: string }[] = [
		{ value: 'all', label: 'Все' },
		{ value: '16', label: '16+' },
		{ value: '18', label: '18+' }
	];

	const limitPresets = [0, 30, 60, 120];

	function readOfflineBytes() {
		offlineBytes = getOfflineBytes();
	}

	$effect(() => {
		readOfflineBytes();
	});

	function openGroup(id: SettingsGroupId) {
		onGroup(id);
	}

	async function copyText(value: string, message: string) {
		try {
			await navigator.clipboard.writeText(value);
			toasts.success(message);
			return true;
		} catch {
			toasts.error('Не удалось скопировать');
			return false;
		}
	}

	async function copyProfileLink() {
		if (await copyText(`${window.location.origin}/channel/${profile.id}`, 'Ссылка на профиль скопирована')) {
			copiedLink = true;
			window.setTimeout(() => (copiedLink = false), 1600);
		}
	}

	async function shareProfile() {
		const url = `${window.location.origin}/channel/${profile.id}`;
		if (navigator.share) {
			try {
				await navigator.share({ title: profile.name, text: 'Мой профиль на VueTube', url });
				return;
			} catch {
				return;
			}
		}
		await copyText(url, 'Ссылка на профиль скопирована');
	}

	async function copyLoginKey() {
		if (!settings.loginKey) return;
		if (await copyText(settings.loginKey, 'Ключ входа скопирован')) {
			copiedKey = true;
			window.setTimeout(() => (copiedKey = false), 1600);
		}
	}

	async function changePassword(event: SubmitEvent) {
		event.preventDefault();
		passwordError = '';
		passwordMessage = '';

		if (!currentPassword) {
			passwordError = 'Введите текущий пароль';
			return;
		}
		if (newPassword.length < 8) {
			passwordError = 'Новый пароль должен быть не короче 8 символов';
			return;
		}
		if (newPassword !== confirmPassword) {
			passwordError = 'Пароли не совпадают';
			return;
		}

		passwordSaving = true;
		try {
			const response = await fetch('/api/account/password', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ currentPassword, newPassword })
			});
			const data = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(data.error || 'Не удалось изменить пароль');
			passwordMessage = 'Пароль изменён. Другие сеансы завершены.';
			currentPassword = '';
			newPassword = '';
			confirmPassword = '';
			toasts.success('Пароль изменён');
		} catch (error) {
			passwordError = error instanceof Error ? error.message : 'Не удалось изменить пароль';
		} finally {
			passwordSaving = false;
		}
	}

	async function clearActivity() {
		if (!activityConfirm) {
			activityConfirm = true;
			return;
		}
		clearingActivity = true;
		try {
			const response = await fetch('/api/account/activity', { method: 'DELETE' });
			if (!response.ok) throw new Error('request failed');
			activityCleared = true;
			toasts.success('История очищена');
		} catch {
			toasts.error('Не удалось очистить историю');
		} finally {
			clearingActivity = false;
			activityConfirm = false;
		}
	}

	async function revokeSessions() {
		revoking = true;
		sessionsMessage = '';
		try {
			const response = await fetch('/api/account/sessions', { method: 'DELETE' });
			if (!response.ok) throw new Error('request failed');
			sessionsMessage = 'Другие сеансы завершены';
			toasts.success('Другие сеансы завершены');
		} catch {
			toasts.error('Не удалось завершить сеансы');
		} finally {
			revoking = false;
		}
	}

	async function generateFamilyCode() {
		const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		let code = '';
		const bytes = crypto.getRandomValues(new Uint8Array(6));
		for (const byte of bytes) code += alphabet[byte % alphabet.length];
		familyCode = `FAM-${code}`;
		await copyText(familyCode, 'Код приглашения скопирован');
	}

	function askFamily() {
		const value = familyInput.trim().toUpperCase();
		if (!value) {
			toasts.error('Введите код приглашения');
			return;
		}
		familyConfirm = value;
	}

	function confirmFamily() {
		if (!familyConfirm) return;
		familyPending = [familyConfirm, ...familyPending].slice(0, 5);
		familyInput = '';
		familyConfirm = '';
		toasts.success('Запрос на привязку отправлен');
	}

	async function deactivateAccount() {
		deactivating = true;
		try {
			const response = await fetch('/api/account/deactivate', { method: 'POST' });
			if (!response.ok) throw new Error('request failed');
			window.location.href = '/login';
		} catch {
			toasts.error('Не удалось деактивировать аккаунт');
			deactivating = false;
		}
	}

	async function deleteAccount() {
		deleteError = '';
		if (deleteConfirm.trim().toUpperCase() !== 'УДАЛИТЬ') {
			deleteError = 'Введите слово УДАЛИТЬ';
			return;
		}
		if (!deletePassword) {
			deleteError = 'Введите пароль';
			return;
		}

		deleting = true;
		try {
			const response = await fetch('/api/account/delete', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ password: deletePassword, confirm: deleteConfirm })
			});
			const data = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(data.error || 'Не удалось удалить аккаунт');
			window.location.href = '/';
		} catch (error) {
			deleteError = error instanceof Error ? error.message : 'Не удалось удалить аккаунт';
		} finally {
			deleting = false;
		}
	}

	async function clearCache() {
		if (!clearCacheConfirm) {
			clearCacheConfirm = true;
			return;
		}
		clearCacheConfirm = false;
		try {
			await clearOfflineVideos();
			onOfflineCount(0);
			readOfflineBytes();
			cacheMessage = 'Кэш очищен';
			toasts.success('Офлайн-кеш очищен');
		} catch {
			toasts.error('Не удалось очистить кэш');
		}
	}

	async function updateDailyLimit(value: number) {
		await onUpdate('dailyLimit', Math.max(0, Math.min(1440, Math.round(value))));
	}
</script>

{#snippet switchRow(
		checked: boolean,
		title: string,
		hint: string,
		onchange: (value: boolean) => void
	)}
		<label class="row row-switch">
			<span class="min-w-0 flex-1">
				<span class="block text-[12.5px] font-semibold leading-snug">{title}</span>
				<span class="mt-0.5 block text-[10.5px] leading-snug text-(--text-tertiary)">{hint}</span>
			</span>
			<span class="toggle">
				<input
					type="checkbox"
					{checked}
					class="toggle-input"
					onchange={(event) => onchange(event.currentTarget.checked)}
				/>
				<span class="toggle-track"><span class="toggle-thumb"></span></span>
			</span>
		</label>
	{/snippet}

	{#snippet actionButton(icon: string, title: string, hint: string, onclick: () => void)}
		<button type="button" class="row row-action" {onclick}>
			<span class="icon-box"><Icon name={icon} size={18} /></span>
			<span class="min-w-0 flex-1 text-left">
				<span class="block text-[12.5px] font-semibold leading-snug">{title}</span>
				<span class="mt-0.5 block text-[10.5px] leading-snug text-(--text-tertiary)">{hint}</span>
			</span>
			<Icon name="chevronRight" size={16} class="text-(--text-tertiary)" />
		</button>
	{/snippet}

	{#snippet actionRow(icon: string, title: string, hint: string, href: string, external = false)}
		<button type="button" class="row row-action" onclick={() => onNavigate(href)}>
			<span class="icon-box"><Icon name={icon} size={18} /></span>
			<span class="min-w-0 flex-1 text-left">
				<span class="block text-[12.5px] font-semibold leading-snug">{title}</span>
				<span class="mt-0.5 block text-[10.5px] leading-snug text-(--text-tertiary)">{hint}</span>
			</span>
			<Icon name={external ? 'external' : 'chevronRight'} size={16} class="text-(--text-tertiary)" />
		</button>
	{/snippet}

	{#if !group}
		<div class="space-y-3 p-4 pb-8">
			<button type="button" class="profile-card" onclick={() => onNavigate(`/channel/${profile.id}`)}>
				<Avatar name={profile.name} image={profile.image} id={profile.id} size={46} />
				<span class="min-w-0 flex-1 text-left">
					<span class="block truncate text-[14px] font-bold">{profile.name}</span>
					<span class="mt-0.5 block truncate text-[11px] text-(--text-secondary)">{handle}</span>
				</span>
				<Icon name="chevronRight" size={17} class="text-(--text-tertiary)" />
			</button>

			<div class="space-y-1.5">
				{#each SETTINGS_GROUPS as item (item.id)}
					<button type="button" class="group-row" onclick={() => openGroup(item.id)}>
						<span class="group-icon"><Icon name={item.icon} size={18} /></span>
						<span class="min-w-0 flex-1 text-left">
							<span class="block text-[12.5px] font-semibold leading-snug">{item.title}</span>
							<span class="mt-0.5 block text-[10.5px] leading-snug text-(--text-tertiary)">
								{item.hint}
							</span>
						</span>
						{#if item.id === 'visibility' && settings.privateAccount}
							<span class="mini-badge">Приватный</span>
						{:else}
							<Icon name="chevronRight" size={16} class="text-(--text-tertiary)" />
						{/if}
					</button>
				{/each}
			</div>

			<p class="pt-1 text-center text-[10px] leading-relaxed text-(--text-tertiary)">
				Настройки применяются к этому аккаунту на всех устройствах
			</p>
		</div>
	{:else if group === 'activity'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Активность</h3>
				{@render switchRow(
					settings.showHistory,
					'История посещений профиля',
					'Показывать просмотренные видео, каналы и зрителей',
					(value) => onUpdate('showHistory', value)
				)}
			</section>

			<section class="card">
				<div class="section-head">
					<h3 class="section-title">Недавние видео</h3>
					<button type="button" class="text-link" onclick={() => onNavigate('/history')}>
						Вся история <Icon name="chevronRight" size={13} />
					</button>
				</div>
				{#if activityCleared || activity.videos.length === 0}
					<p class="empty-line">История просмотра пуста</p>
				{:else}
					<div class="space-y-1.5">
						{#each activity.videos.slice(0, 4) as video (video.id)}
							<button
								type="button"
								class="row row-action !py-1.5"
								onclick={() => onNavigate(video.isShort ? `/shorts?v=${video.id}` : `/watch/${video.id}`)}
							>
								<span class="thumb">
									{#if video.thumbnail}<img src={video.thumbnail} alt="" />{/if}
								</span>
								<span class="min-w-0 flex-1 text-left">
									<span class="block truncate text-[11.5px] font-semibold">{video.title}</span>
									<span class="mt-0.5 block text-[10px] text-(--text-tertiary)">
										{video.watchedAt
											? new Date(video.watchedAt).toLocaleDateString('ru-RU')
											: 'Недавно'}
									</span>
								</span>
							</button>
						{/each}
					</div>
				{/if}
			</section>

			<section class="card">
				<h3 class="section-title">Каналы и зрители</h3>
				{#if activityCleared || activity.channels.length === 0}
					<p class="empty-line">Пока пусто</p>
				{:else}
					<div class="space-y-1.5">
						{#each activity.channels.slice(0, 3) as channel (channel.id)}
							<button type="button" class="row row-action !py-1.5" onclick={() => onNavigate(`/channel/${channel.id}`)}>
								<Avatar name={channel.name} image={channel.image} id={channel.id} size={30} />
								<span class="min-w-0 flex-1 truncate text-left text-[11.5px] font-semibold">{channel.name}</span>
								<Icon name="chevronRight" size={15} class="text-(--text-tertiary)" />
							</button>
						{/each}
					</div>
				{/if}
				{#if settings.showHistory && activity.visitors.length > 0 && !activityCleared}
					<div class="my-2 h-px bg-(--border)"></div>
					{#each activity.visitors.slice(0, 3) as visitor (visitor.id)}
						<button type="button" class="row row-action !py-1.5" onclick={() => onNavigate(`/channel/${visitor.id}`)}>
							<Avatar name={visitor.name} image={visitor.image} id={visitor.id} size={30} />
							<span class="min-w-0 flex-1 truncate text-left text-[11.5px] font-semibold">{visitor.name}</span>
							<span class="text-[10px] text-(--text-tertiary)">зритель</span>
						</button>
					{/each}
				{/if}
			</section>

			<button type="button" class="danger-outline" disabled={clearingActivity} onclick={clearActivity}>
				<Icon name="trash" size={15} />
				{clearingActivity
					? 'Очищаем…'
					: activityConfirm
						? 'Нажмите ещё раз для подтверждения'
						: 'Очистить историю'}
			</button>
		</div>
	{:else if group === 'publications'}
		<div class="space-y-3 p-4 pb-8">
			<section class="stat-grid">
				<div class="stat"><strong>{publications.total}</strong><span>всего</span></div>
				<div class="stat"><strong>{publications.public}</strong><span>публичных</span></div>
				<div class="stat"><strong>{publications.shorts}</strong><span>Shorts</span></div>
				<div class="stat"><strong>{publications.private + publications.unlisted}</strong><span>скрытых</span></div>
			</section>

			<section class="card !p-1.5">
				{@render actionRow('upload', 'Загрузить видео', 'Опубликовать ролик или Shorts', '/upload')}
				{@render actionRow('film', 'Управление контентом', 'Редактирование, видимость и удаление', '/studio/analytics?tab=content')}
				{@render actionRow('comment', 'Комментарии', 'Модерировать отзывы под видео', '/studio/analytics?tab=comments')}
				{@render actionRow('radio', 'Трансляции', 'Эфир, премьеры и записи', '/studio')}
				{@render actionRow('edit', 'Настройка канала', 'Оформление и описание', '/studio/analytics?tab=customization')}
			</section>

			<p class="note">
				Публикации управляются в Studio. Здесь отображается только сводка по вашему каналу.
			</p>
		</div>
	{:else if group === 'preferences'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Тема</h3>
				<div class="theme-row">
					{#each themeOptions as option (option.value)}
						<button
							type="button"
							class="theme-btn"
							class:theme-btn-active={settings.theme === option.value}
							onclick={() => onUpdate('theme', option.value)}
						>
							<Icon name={option.icon} size={14} />
							{option.label}
						</button>
					{/each}
				</div>
			</section>

			<section class="card">
				<h3 class="section-title">Воспроизведение</h3>
				{@render switchRow(settings.autoplay, 'Автовоспроизведение', 'Следующее видео включается автоматически', (value) => onUpdate('autoplay', value))}
				{@render switchRow(settings.music, 'Музыка в рекомендациях', 'Показывать треки и музыкальные подборки', (value) => onUpdate('music', value))}
				{@render switchRow(settings.compact, 'Компактный список', 'Меньше отступов в лентах и списках', (value) => onUpdate('compact', value))}
			</section>

			<section class="card !p-1.5">
				{@render actionRow('smile', 'Любимые категории', 'Настроить рекомендации на главной', '/')}
				{@render actionButton('history', 'Центр активности', 'История и интересы', () => openGroup('activity'))}
			</section>
		</div>
	{:else if group === 'live'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<div class="flex items-start gap-3">
					<span class="icon-box icon-box-red"><Icon name="radio" size={19} /></span>
					<div>
						<h3 class="text-[13px] font-bold">ЭФИР</h3>
						<p class="mt-1 text-[11px] leading-relaxed text-(--text-secondary)">
							Трансляции, премьеры и чат со зрителями в реальном времени.
						</p>
					</div>
				</div>
				<div class="mt-3">
					{@render switchRow(settings.liveNotifications, 'Уведомления об эфирах', 'Напоминать о начале трансляций любимых каналов', (value) => onUpdate('liveNotifications', value))}
				</div>
			</section>

			<section class="card !p-1.5">
				{@render actionRow('radio', 'Начать трансляцию', 'Открыть Studio и настроить эфир', '/studio')}
				{@render actionRow('settings', 'Настройки эфира', 'Заголовок, чат и доступ', '/studio/analytics?tab=customization')}
				{@render actionRow('chart', 'Аналитика эфиров', 'Зрители и вовлечённость', '/studio/analytics')}
			</section>

			<p class="note">Ключ трансляции и подключение OBS доступны в Studio.</p>
		</div>
	{:else if group === 'notifications'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Уведомления</h3>
				{@render switchRow(settings.notifications, 'Уведомления в приложении', 'Новые видео, ответы и события в шапке', (value) => onUpdate('notifications', value))}
				{@render switchRow(settings.liveNotifications, 'Эфиры и премьеры', 'Напоминания о начале трансляций', (value) => onUpdate('liveNotifications', value))}
				{@render switchRow(settings.messages, 'Сообщения', 'Входящие и обмен сообщениями', (value) => onUpdate('messages', value))}
			</section>
			<section class="card !p-1.5">
				{@render actionRow('bell', 'Открыть уведомления', 'Все события аккаунта', '/notifications')}
				{@render actionRow('chat', 'Входящие', 'Личные сообщения и запросы', '/notifications')}
			</section>
			<p class="note">Push-уведомления зависят от разрешений браузера на этом устройстве.</p>
		</div>
	{:else if group === 'wellbeing'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Время и благополучие</h3>
				<p class="mb-3 text-[11px] leading-relaxed text-(--text-secondary)">
					Ограничьте время просмотра в день. После лимита появится напоминание сделать перерыв.
				</p>
				<div class="limit-box">
					<div class="flex items-center gap-2">
						<input
							type="number"
							min="0"
							max="1440"
							value={settings.dailyLimit}
							class="field h-10 w-[86px] px-2 text-center text-[14px] font-bold"
							onchange={(event) => updateDailyLimit(Number(event.currentTarget.value))}
						/>
						<span class="text-[11.5px] font-semibold text-(--text-secondary)">минут в день</span>
					</div>
					<div class="mt-3 grid grid-cols-4 gap-1.5">
						{#each limitPresets as preset (preset)}
							<button
								type="button"
								class="preset-btn"
								class:preset-btn-active={settings.dailyLimit === preset}
								onclick={() => updateDailyLimit(preset)}
							>
								{preset === 0 ? 'Без' : `${preset}м`}
							</button>
						{/each}
					</div>
					<p class="mt-2 text-[10px] text-(--text-tertiary)">0 минут — без ограничений</p>
				</div>
			</section>
			<section class="card">
				{@render switchRow(settings.showHistory, 'История посещений', 'Показывать активность в центре активности', (value) => onUpdate('showHistory', value))}
			</section>
			<p class="note">Напоминания о перерывах показываются поверх плеера и не блокируют просмотр.</p>
		</div>
	{:else if group === 'family'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				{@render switchRow(settings.familyLinking, 'Привязка аккаунтов семьи', 'Общий доступ для близких и подтверждение через коды', (value) => onUpdate('familyLinking', value))}
			</section>

			{#if !settings.familyLinking}
				<section class="card flex items-start gap-3">
					<span class="icon-box"><Icon name="users" size={18} /></span>
					<p class="text-[11px] leading-relaxed text-(--text-secondary)">
						Включите привязку, чтобы приглашать близких по одноразовому коду и подтверждать запросы.
					</p>
				</section>
			{:else}
				<section class="card">
					<h3 class="section-title">Код приглашения</h3>
					<p class="mb-3 text-[11px] leading-relaxed text-(--text-secondary)">
						Отправьте код близкому человеку. Он действует 24 часа и только один раз.
					</p>
					{#if familyCode}
						<div class="invite-code">{familyCode}</div>
						<div class="mt-2 grid grid-cols-2 gap-2">
							<button type="button" class="btn-secondary h-9 text-[11px]" onclick={() => copyText(familyCode, 'Код скопирован')}>
								<Icon name="copy" size={14} /> Копировать
							</button>
							<button type="button" class="btn-secondary h-9 text-[11px]" onclick={generateFamilyCode}>
								<Icon name="repost" size={14} /> Новый код
							</button>
						</div>
					{:else}
						<button type="button" class="btn-primary h-10 w-full text-[12px]" onclick={generateFamilyCode}>
							<Icon name="qr" size={15} /> Создать код приглашения
						</button>
					{/if}
				</section>

				<section class="card">
					<h3 class="section-title">Принять приглашение</h3>
					<label class="flex flex-col gap-2">
						<input
							bind:value={familyInput}
							type="text"
							class="field h-10 w-full px-3 text-[12px] uppercase"
							placeholder="FAM-XXXXXX"
							maxlength="16"
						/>
						<button type="button" class="btn-secondary h-10 w-full text-[12px]" onclick={askFamily}>
							<Icon name="send" size={15} /> Отправить запрос
						</button>
					</label>

					{#if familyConfirm}
						<div class="confirm-box">
							<p class="text-[11.5px] font-semibold">Подтвердить привязку по коду {familyConfirm}?</p>
							<p class="mt-1 text-[10.5px] leading-relaxed text-(--text-tertiary)">
								Владелец аккаунта получит запрос на подтверждение.
							</p>
							<div class="mt-3 flex gap-2">
								<button type="button" class="btn-primary h-9 flex-1 text-[11.5px]" onclick={confirmFamily}>
									Подтвердить
								</button>
								<button type="button" class="btn-secondary h-9 flex-1 text-[11.5px]" onclick={() => (familyConfirm = '')}>
									Отмена
								</button>
							</div>
						</div>
					{/if}

					{#if familyPending.length > 0}
						<div class="mt-3 space-y-1.5">
							{#each familyPending as code (code)}
								<div class="pending-row">
									<Icon name="clock" size={14} />
									<span class="min-w-0 flex-1 truncate text-[11.5px] font-semibold">{code}</span>
									<span class="text-[9.5px] font-bold uppercase text-(--text-tertiary)">Ожидает</span>
								</div>
							{/each}
						</div>
					{/if}
				</section>
			{/if}
		</div>
	{:else if group === 'account'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Данные аккаунта</h3>
				<div class="info-row"><span>Имя</span><strong>{profile.name}</strong></div>
				<div class="info-row"><span>Юзернейм</span><strong>{profile.username ? `@${profile.username}` : '—'}</strong></div>
				<div class="info-row"><span>Email</span><strong class="truncate">{profile.email || '—'}</strong></div>
				<div class="info-row"><span>ID</span><strong class="truncate">{profile.id.slice(0, 12)}…</strong></div>
				<button type="button" class="btn-secondary mt-3 h-9 w-full text-[11.5px]" onclick={() => onNavigate('/settings#profile')}>
					<Icon name="edit" size={14} /> Изменить профиль
				</button>
			</section>

			<section class="card">
				<h3 class="section-title">Ключ входа</h3>
				<p class="mb-3 text-[11px] leading-relaxed text-(--text-secondary)">
					Резервный ключ для доступа к аккаунту. Никому его не передавайте.
				</p>
				<div class="key-box">
					<code>{revealKey ? displayLoginKey : '••••-••••-••••-••••'}</code>
					<button type="button" class="icon-btn !h-8 !w-8" onclick={() => (revealKey = !revealKey)} aria-label="Показать ключ">
						<Icon name={revealKey ? 'eyeOff' : 'eye'} size={15} />
					</button>
					<button type="button" class="icon-btn !h-8 !w-8" onclick={copyLoginKey} aria-label="Скопировать ключ">
						<Icon name={copiedKey ? 'check' : 'copy'} size={15} />
					</button>
				</div>
			</section>

			<section class="card">
				<button type="button" class="section-toggle" onclick={() => (passwordOpen = !passwordOpen)}>
					<span class="flex items-center gap-2"><Icon name="key" size={16} /> Пароль</span>
					<Icon name={passwordOpen ? 'chevronUp' : 'chevronDown'} size={16} />
				</button>
				{#if passwordOpen}
					<form class="mt-3 space-y-2.5" onsubmit={changePassword}>
						<input
							bind:value={currentPassword}
							type="password"
							autocomplete="current-password"
							class="field h-10 w-full px-3 text-[12px]"
							placeholder="Текущий пароль"
						/>
						<input
							bind:value={newPassword}
							type="password"
							autocomplete="new-password"
							class="field h-10 w-full px-3 text-[12px]"
							placeholder="Новый пароль (от 8 символов)"
						/>
						<input
							bind:value={confirmPassword}
							type="password"
							autocomplete="new-password"
							class="field h-10 w-full px-3 text-[12px]"
							placeholder="Повторите новый пароль"
						/>
						{#if passwordError}
							<p class="text-[11px] font-semibold text-red-500">{passwordError}</p>
						{/if}
						{#if passwordMessage}
							<p class="text-[11px] font-semibold text-emerald-500">{passwordMessage}</p>
						{/if}
						<button type="submit" class="btn-primary h-10 w-full text-[12px]" disabled={passwordSaving}>
							<Icon name="check" size={15} />
							{passwordSaving ? 'Сохраняем…' : 'Изменить пароль'}
						</button>
					</form>
				{/if}
			</section>

			<section class="card">
				<h3 class="section-title">Статус аккаунта</h3>
				{#if !deactivateOpen}
					<button type="button" class="row row-action" onclick={() => (deactivateOpen = true)}>
						<span class="icon-box"><Icon name="eyeOff" size={18} /></span>
						<span class="min-w-0 flex-1 text-left">
							<span class="block text-[12.5px] font-semibold">Деактивировать аккаунт</span>
							<span class="mt-0.5 block text-[10.5px] text-(--text-tertiary)">Выйти на всех устройствах</span>
						</span>
						<Icon name="chevronRight" size={16} class="text-(--text-tertiary)" />
					</button>
				{:else}
					<div class="confirm-box">
						<p class="text-[11.5px] font-semibold">Деактивировать аккаунт?</p>
						<p class="mt-1 text-[10.5px] leading-relaxed text-(--text-tertiary)">
							Все сеансы будут завершены. Аккаунт и публикации сохранятся — вы сможете войти снова.
						</p>
						<div class="mt-3 flex gap-2">
							<button type="button" class="btn-secondary h-9 flex-1 text-[11.5px]" onclick={() => (deactivateOpen = false)}>
								Отмена
							</button>
							<button type="button" class="btn-primary h-9 flex-1 text-[11.5px]" disabled={deactivating} onclick={deactivateAccount}>
								{deactivating ? 'Выходим…' : 'Деактивировать'}
							</button>
						</div>
					</div>
				{/if}

				{#if !deleteOpen}
					<button type="button" class="row row-action row-danger mt-1.5" onclick={() => (deleteOpen = true)}>
						<span class="icon-box icon-box-red"><Icon name="trash" size={18} /></span>
						<span class="min-w-0 flex-1 text-left">
							<span class="block text-[12.5px] font-semibold text-red-500">Удалить аккаунт</span>
							<span class="mt-0.5 block text-[10.5px] text-(--text-tertiary)">Без возможности восстановления</span>
						</span>
						<Icon name="chevronRight" size={16} class="text-(--text-tertiary)" />
					</button>
				{:else}
					<div class="confirm-box confirm-danger">
						<p class="text-[11.5px] font-semibold text-red-500">Удалить аккаунт навсегда?</p>
						<p class="mt-1 text-[10.5px] leading-relaxed text-(--text-tertiary)">
							Видео, комментарии и настройки будут удалены без возможности восстановления.
						</p>
						<input
							bind:value={deleteConfirm}
							type="text"
							class="field mt-3 h-9 w-full px-3 text-[12px] uppercase"
							placeholder="Введите УДАЛИТЬ"
						/>
						<input
							bind:value={deletePassword}
							type="password"
							class="field mt-2 h-9 w-full px-3 text-[12px]"
							placeholder="Пароль аккаунта"
						/>
						{#if deleteError}
							<p class="mt-1.5 text-[10.5px] font-semibold text-red-500">{deleteError}</p>
						{/if}
						<div class="mt-3 flex gap-2">
							<button type="button" class="btn-secondary h-9 flex-1 text-[11.5px]" onclick={() => (deleteOpen = false)}>
								Отмена
							</button>
							<button type="button" class="btn-danger h-9 flex-1 text-[11.5px]" disabled={deleting} onclick={deleteAccount}>
								{deleting ? 'Удаляем…' : 'Удалить'}
							</button>
						</div>
					</div>
				{/if}
			</section>
		</div>
	{:else if group === 'security'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Безопасность и разрешения</h3>
				{@render switchRow(settings.twoFactor, 'Двухфакторная защита', 'Дополнительное подтверждение при входе', (value) => onUpdate('twoFactor', value))}
				{@render switchRow(settings.securityAlerts, 'Оповещения о входе', 'Сообщать о новых устройствах и сеансах', (value) => onUpdate('securityAlerts', value))}
			</section>

			<section class="card">
				<div class="flex items-center justify-between gap-2">
					<h3 class="section-title">Сеансы</h3>
					<span class="mini-badge">{sessionCount} активно</span>
				</div>
				<p class="text-[11px] leading-relaxed text-(--text-secondary)">
					Завершите все сеансы, кроме текущего, если заметили подозрительную активность.
				</p>
				{#if sessionsMessage}
					<p class="mt-2 text-[11px] font-semibold text-emerald-500">{sessionsMessage}</p>
				{/if}
				<button type="button" class="btn-secondary mt-3 h-9 w-full text-[11.5px]" disabled={revoking} onclick={revokeSessions}>
					<Icon name="lock" size={14} />
					{revoking ? 'Завершаем…' : 'Завершить другие сеансы'}
				</button>
			</section>

			<section class="card !p-1.5">
				{@render actionButton('key', 'Изменить пароль', 'Пароль и завершение других сеансов', () => { passwordOpen = true; onGroup('account'); })}
			</section>

			<div class="grid grid-cols-2 gap-2">
				<button type="button" class="btn-secondary h-10 text-[11.5px]" onclick={() => { passwordOpen = true; onGroup('account'); }}>
					<Icon name="key" size={14} /> Пароль
				</button>
				<button type="button" class="btn-secondary h-10 text-[11.5px]" onclick={() => onNavigate('/help/safety')}>
					<Icon name="help" size={14} /> Безопасность
				</button>
			</div>
		</div>
	{:else if group === 'share'}
		<div class="space-y-3 p-4 pb-8">
			<section class="share-card">
				<Avatar name={profile.name} image={profile.image} id={profile.id} size={56} />
				<p class="mt-2 text-[14px] font-bold">{profile.name}</p>
				<p class="text-[11px] text-(--text-secondary)">{handle}</p>
				<p class="mt-3 truncate text-[10.5px] text-(--text-tertiary)">
					{settings.loginKey ? `vntu.be/channel/${profile.id.slice(0, 8)}` : `/channel/${profile.id.slice(0, 8)}`}
				</p>
			</section>

			<div class="grid grid-cols-2 gap-2">
				<button type="button" class="btn-primary h-10 text-[11.5px]" onclick={copyProfileLink}>
					<Icon name={copiedLink ? 'check' : 'copy'} size={15} />
					{copiedLink ? 'Скопировано' : 'Копировать'}
				</button>
				<button type="button" class="btn-secondary h-10 text-[11.5px]" onclick={shareProfile}>
					<Icon name="share" size={15} /> Поделиться
				</button>
			</div>

			<section class="card !p-1.5">
				{@render actionButton('qr', 'Мой QR-код', 'Показать или скачать код профиля', onOpenQr)}
				{@render actionButton('scan', 'Сканировать QR', 'Открыть профиль другого человека', onOpenQr)}
			</section>

			<section class="card">
				{@render switchRow(settings.profileSharing, 'Показывать профиль', 'Разрешить находить канал по ссылке и имени', (value) => onUpdate('profileSharing', value))}
			</section>

			<div class="grid grid-cols-2 gap-2">
				<button type="button" class="btn-secondary h-10 text-[11.5px]" onclick={onOpenQr}>
					<Icon name="qr" size={14} /> Открыть QR
				</button>
				<button type="button" class="btn-secondary h-10 text-[11.5px]" onclick={() => onNavigate(`/channel/${profile.id}`)}>
					<Icon name="external" size={14} /> Мой канал
				</button>
			</div>
		</div>
	{:else if group === 'visibility'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Видимость</h3>
				{@render switchRow(settings.privateAccount, 'Приватный аккаунт', 'Видео не попадают в общую ленту и поиск', (value) => onUpdate('privateAccount', value))}
				{@render switchRow(settings.showHistory, 'История посещений', 'Показывать активность в центре активности', (value) => onUpdate('showHistory', value))}
			</section>

			<section class="card">
				<h3 class="section-title">Заблокированные аккаунты</h3>
				{#if blocked.length === 0}
					<p class="empty-line">Никого не заблокировано</p>
				{:else}
					<div class="space-y-1.5">
						{#each blocked as item (item.id)}
							<div class="row row-static">
								<Avatar name={item.name} image={item.image} id={item.id} size={32} />
								<span class="min-w-0 flex-1 truncate text-[12px] font-semibold">{item.name}</span>
								<button type="button" class="btn-secondary h-8 px-3 text-[10.5px]" onclick={() => onUnblock(item.id)}>
									Разблокировать
								</button>
							</div>
						{/each}
					</div>
				{/if}
			</section>

			<p class="note">Заблокированные не могут комментировать ваши видео и писать вам.</p>
		</div>
	{:else if group === 'interactions'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Взаимодействия</h3>
				{@render switchRow(settings.comments, 'Комментарии', 'Разрешить комментарии к вашим видео', (value) => onUpdate('comments', value))}
				{@render switchRow(settings.mentions, 'Упоминания', 'Уведомлять, когда вас упоминают', (value) => onUpdate('mentions', value))}
				{@render switchRow(settings.reuseContent, 'Повторное использование контента', 'Разрешить другим использовать ваш контент', (value) => onUpdate('reuseContent', value))}
				{@render switchRow(settings.showProfileOnLinks, 'Профиль при отправке ссылок', 'Показывать карточку канала в мессенджерах', (value) => onUpdate('showProfileOnLinks', value))}
				{@render switchRow(settings.downloads, 'Скачивание видео', 'Разрешить загрузки ваших публикаций', (value) => onUpdate('downloads', value))}
				{@render switchRow(settings.showViewers, 'Зрители', 'Показывать, кто смотрел ваш профиль', (value) => onUpdate('showViewers', value))}
			</section>

			<section class="card">
				<h3 class="section-title">Кто видит</h3>
				<label class="select-row">
					<span>Подписки</span>
					<select
						value={settings.subscriptionsVisibility}
						onchange={(event) => onUpdate('subscriptionsVisibility', event.currentTarget.value as VisibilityScope)}
					>
						{#each visibilityOptions as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>
				<label class="select-row">
					<span>Понравившиеся видео</span>
					<select
						value={settings.likedVisibility}
						onchange={(event) => onUpdate('likedVisibility', event.currentTarget.value as VisibilityScope)}
					>
						{#each visibilityOptions as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>
			</section>
		</div>
	{:else if group === 'display'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Тема</h3>
				<div class="theme-row">
					{#each themeOptions as option (option.value)}
						<button
							type="button"
							class="theme-btn"
							class:theme-btn-active={settings.theme === option.value}
							onclick={() => onUpdate('theme', option.value)}
						>
							<Icon name={option.icon} size={14} />
							{option.label}
						</button>
					{/each}
				</div>
			</section>

			<section class="card">
				<h3 class="section-title">Контент и отображение</h3>
				{@render switchRow(settings.music, 'Музыка', 'Показывать треки и подборки', (value) => onUpdate('music', value))}
				{@render switchRow(settings.messages, 'Входящие и сообщения', 'Обмен сообщениями внутри VueTube', (value) => onUpdate('messages', value))}
				{@render switchRow(settings.compact, 'Компактный режим', 'Меньше отступов в списках', (value) => onUpdate('compact', value))}
				{@render switchRow(settings.autoplay, 'Автовоспроизведение', 'Следующее видео включается само', (value) => onUpdate('autoplay', value))}
			</section>

			<section class="card">
				<h3 class="section-title">Ограничение аудитории</h3>
				<div class="theme-row">
					{#each ageOptions as option (option.value)}
						<button
							type="button"
							class="theme-btn"
							class:theme-btn-active={settings.ageRestriction === option.value}
							onclick={() => onUpdate('ageRestriction', option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
				<p class="mt-2 text-[10px] leading-relaxed text-(--text-tertiary)">
					Определяет, какой контент показывается в рекомендациях.
				</p>
			</section>

			<section class="card !p-1.5">
				{@render actionButton('history', 'Центр активности', 'История и интересы', () => openGroup('activity'))}
			</section>
		</div>
	{:else if group === 'cache'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<div class="flex items-center justify-between gap-2">
					<h3 class="section-title">Видео офлайн</h3>
					<span class="mini-badge">{offlineCount} / 200</span>
				</div>
				<p class="text-[11px] leading-relaxed text-(--text-secondary)">
					Скачанные ролики хранятся в кеше телефона и доступны без интернета.
				</p>
				{#if offlineBytes > 0}
					<p class="mt-1.5 text-[10.5px] text-(--text-tertiary)">Занято {formatBytes(offlineBytes)}</p>
				{/if}
				<div class="mt-3 grid grid-cols-2 gap-2">
					<button type="button" class="btn-primary h-9 text-[11.5px]" onclick={onOpenOffline}>
						<Icon name="download" size={14} /> Скачать
					</button>
					<button type="button" class="btn-secondary h-9 text-[11.5px]" onclick={clearCache}>
						<Icon name="trash" size={14} />
						{clearCacheConfirm ? 'Точно?' : 'Очистить'}
					</button>
				</div>
				{#if cacheMessage}
					<p class="mt-2 text-[10.5px] font-semibold text-emerald-500">{cacheMessage}</p>
				{/if}
			</section>

			<section class="card">
				<h3 class="section-title">Мобильный трафик</h3>
				{@render switchRow(settings.saveData, 'Экономия трафика', 'Снижать качество видео в мобильной сети', (value) => onUpdate('saveData', value))}
				{@render switchRow(settings.downloads, 'Загрузки', 'Разрешить скачивание видео на устройство', (value) => onUpdate('downloads', value))}
			</section>

			<p class="note">Очистка данных сайта в браузере также удалит все офлайн-видео.</p>
		</div>
	{:else if group === 'support'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card !p-1.5">
				{@render actionRow('help', 'Центр поддержки', 'Ответы на частые вопросы', '/help')}
				{@render actionRow('lock', 'Центр конфиденциальности', 'Правила и безопасность', '/help/safety')}
				{@render actionButton('info', 'Условия использования', 'Правила платформы VueTube', () => (legal = legal === 'terms' ? null : 'terms'))}
				{@render actionButton('lock', 'Политика конфиденциальности', 'Как мы обрабатываем данные', () => (legal = legal === 'privacy' ? null : 'privacy'))}
				{@render actionRow('mail', 'Сообщить о проблеме', 'Связаться с поддержкой', '/help/account')}
			</section>

			<button
				type="button"
				class="legal-toggle"
				onclick={() => (legal = legal === 'terms' ? null : 'terms')}
			>
				Показать условия использования
				<Icon name={legal === 'terms' ? 'chevronUp' : 'chevronDown'} size={15} />
			</button>
			{#if legal === 'terms'}
				<section class="card text-[11px] leading-relaxed text-(--text-secondary)">
					<p>
						Используя VueTube, вы соглашаетесь соблюдать правила сообщества: не публиковать
						противозаконный контент, не выдавать себя за других людей и не нарушать авторские права.
					</p>
					<p class="mt-2">
						За нарушение правил аккаунт может быть ограничен вплоть до блокировки. Условия могут
						обновляться — актуальная версия всегда доступна в этом разделе.
					</p>
				</section>
			{/if}

			<button
				type="button"
				class="legal-toggle"
				onclick={() => (legal = legal === 'privacy' ? null : 'privacy')}
			>
				Показать политику конфиденциальности
				<Icon name={legal === 'privacy' ? 'chevronUp' : 'chevronDown'} size={15} />
			</button>
			{#if legal === 'privacy'}
				<section class="card text-[11px] leading-relaxed text-(--text-secondary)">
					<p>
						Мы храним данные аккаунта, историю просмотров и настройки, чтобы обеспечить работу
						платформы. Пароли хранятся в виде хешей и не передаются третьим лицам.
					</p>
					<p class="mt-2">
						Вы можете очистить историю или удалить аккаунт в любой момент в разделе «Аккаунт».
						Данные удаляются без возможности восстановления.
					</p>
				</section>
			{/if}
		</div>
	{:else if group === 'signin'}
		<div class="space-y-3 p-4 pb-8">
			<section class="card">
				<h3 class="section-title">Текущий аккаунт</h3>
				<div class="row row-static">
					<Avatar name={profile.name} image={profile.image} id={profile.id} size={40} />
					<span class="min-w-0 flex-1">
						<span class="block truncate text-[12.5px] font-semibold">{profile.name}</span>
						<span class="mt-0.5 block truncate text-[10.5px] text-(--text-tertiary)">{profile.email}</span>
					</span>
					<Icon name="check" size={16} class="text-emerald-500" />
				</div>
			</section>

			<form method="POST" action="/logout">
				<button type="submit" class="btn-primary h-11 w-full text-[12.5px]">
					<Icon name="repost" size={16} />
					Сменить аккаунт
				</button>
			</form>

			<form method="POST" action="/logout">
				<button type="submit" class="btn-secondary h-11 w-full text-[12.5px]">
					<Icon name="logout" size={16} />
					Выйти из аккаунта
				</button>
			</form>

			<button type="button" class="btn-secondary h-10 w-full text-[11.5px]" onclick={() => onNavigate('/register')}>
				<Icon name="plus" size={15} /> Создать новый аккаунт
			</button>

			<p class="note">После выхода офлайн-видео останутся на этом устройстве.</p>
		</div>
	{/if}

<style>
	.profile-card {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 11px;
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 11px;
		text-align: left;
		transition: background-color 0.16s ease, transform 0.16s ease;
	}

	.profile-card:hover {
		background: var(--bg-hover);
	}

	.profile-card:active {
		transform: scale(0.99);
	}

	.group-row {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 11px;
		border: 1px solid var(--border);
		border-radius: 15px;
		background: var(--bg-elevated);
		padding: 10px 11px;
		text-align: left;
		transition: background-color 0.16s ease, transform 0.16s ease;
	}

	.group-row:hover {
		background: var(--bg-hover);
	}

	.group-row:active {
		transform: scale(0.99);
	}

	.group-icon {
		display: grid;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 11px;
		background: var(--bg-subtle);
	}

	.card {
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 13px;
	}

	.section-title {
		font-family: var(--font-display, inherit);
		font-size: 12.5px;
		font-weight: 800;
		letter-spacing: -0.01em;
	}

	.section-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}

	.text-link {
		display: inline-flex;
		align-items: center;
		gap: 1px;
		font-size: 10.5px;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.row {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		padding: 8px;
		text-align: left;
		transition: background-color 0.15s ease;
	}

	.row:hover {
		background: var(--bg-subtle);
	}

	.row-switch {
		cursor: pointer;
		padding: 9px 8px;
	}

	.row-action {
		cursor: pointer;
	}

	.row-static {
		padding: 5px 0;
	}

	.row-danger:hover {
		background: rgb(239 68 68 / 0.08);
	}

	.icon-box {
		display: grid;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 11px;
		background: var(--bg-subtle);
	}

	.icon-box-red {
		background: rgb(239 68 68 / 0.12);
		color: #ef4444;
	}

	.mini-badge {
		flex-shrink: 0;
		border-radius: 999px;
		background: var(--bg-subtle);
		padding: 3px 7px;
		font-size: 9px;
		font-weight: 800;
		color: var(--text-secondary);
	}

	.thumb {
		width: 58px;
		height: 34px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 7px;
		background: var(--bg-active);
	}

	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.empty-line {
		border-radius: 11px;
		background: var(--bg-subtle);
		padding: 12px;
		font-size: 11px;
		color: var(--text-tertiary);
	}

	.note {
		padding: 0 6px;
		text-align: center;
		font-size: 10px;
		line-height: 1.55;
		color: var(--text-tertiary);
	}

	.stat-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 6px;
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		border: 1px solid var(--border);
		border-radius: 14px;
		background: var(--bg-elevated);
		padding: 10px 4px;
	}

	.stat strong {
		font-family: var(--font-display, inherit);
		font-size: 18px;
		line-height: 1;
		font-weight: 800;
	}

	.stat span {
		font-size: 9px;
		font-weight: 600;
		color: var(--text-tertiary);
		text-align: center;
	}

	.theme-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 9px;
	}

	.theme-btn {
		display: inline-flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		gap: 5px;
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		background: var(--bg-subtle);
		padding: 8px 6px;
		font-size: 10.5px;
		font-weight: 700;
		color: var(--text-secondary);
		transition: all 0.16s ease;
	}

	.theme-btn-active {
		background: var(--text);
		border-color: var(--text);
		color: var(--bg);
	}

	.limit-box {
		border-radius: 13px;
		background: var(--bg-subtle);
		padding: 12px;
	}

	.preset-btn {
		border-radius: 9px;
		background: var(--bg-elevated);
		padding: 7px 2px;
		font-size: 10.5px;
		font-weight: 700;
		color: var(--text-secondary);
		transition: all 0.16s ease;
	}

	.preset-btn-active {
		background: var(--text);
		color: var(--bg);
	}

	.info-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border-radius: 10px;
		padding: 6px 2px;
		font-size: 11.5px;
	}

	.info-row span {
		color: var(--text-tertiary);
	}

	.info-row strong {
		font-weight: 700;
		text-align: right;
	}

	.key-box {
		display: flex;
		align-items: center;
		gap: 4px;
		border-radius: 12px;
		background: var(--bg-subtle);
		padding: 8px 8px 8px 12px;
	}

	.key-box code {
		flex: 1;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
	}

	.section-toggle {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: 12.5px;
		font-weight: 700;
	}

	.confirm-box {
		border-radius: 12px;
		background: var(--bg-subtle);
		padding: 11px;
	}

	.confirm-danger {
		background: rgb(239 68 68 / 0.07);
	}

	.danger-outline {
		display: flex;
		width: 100%;
		height: 42px;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border: 1px solid rgb(239 68 68 / 0.3);
		border-radius: 12px;
		background: rgb(239 68 68 / 0.06);
		font-size: 11.5px;
		font-weight: 700;
		color: #ef4444;
	}

	.btn-danger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border-radius: 10px;
		background: #ef4444;
		font-weight: 700;
		color: #fff;
	}

	.select-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border-radius: 11px;
		background: var(--bg-subtle);
		padding: 8px 10px;
		font-size: 11.5px;
		font-weight: 600;
	}

	.select-row + .select-row {
		margin-top: 6px;
	}

	.select-row select {
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg-elevated);
		padding: 5px 7px;
		font-size: 10.5px;
		font-weight: 700;
		color: var(--text);
		outline: none;
	}

	.invite-code {
		border: 1px dashed var(--border-strong);
		border-radius: 13px;
		background: var(--bg-subtle);
		padding: 14px;
		text-align: center;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 20px;
		font-weight: 800;
		letter-spacing: 0.12em;
	}

	.pending-row {
		display: flex;
		align-items: center;
		gap: 7px;
		border-radius: 10px;
		background: var(--bg-subtle);
		padding: 7px 9px;
	}

	.share-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		border: 1px solid var(--border);
		border-radius: 20px;
		background:
			radial-gradient(100% 100% at 50% 0%, rgb(255 255 255 / 0.06), transparent 60%),
			var(--bg-elevated);
		padding: 18px 14px;
		text-align: center;
	}

	.legal-toggle {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		border-radius: 12px;
		background: var(--bg-subtle);
		padding: 10px 12px;
		font-size: 11px;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.toggle {
		position: relative;
		display: inline-flex;
		flex-shrink: 0;
	}

	.toggle-input {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.toggle-track {
		display: inline-flex;
		align-items: center;
		width: 38px;
		height: 21px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--bg-active);
		padding: 2px;
		transition: background-color 0.25s ease, border-color 0.25s ease;
	}

	.toggle-thumb {
		display: block;
		width: 15px;
		height: 15px;
		border-radius: 50%;
		background: var(--text-tertiary);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
		transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.25s ease;
	}

	.toggle-input:checked + .toggle-track {
		background: var(--accent);
		border-color: var(--accent);
	}

	.toggle-input:checked + .toggle-track .toggle-thumb {
		transform: translateX(17px);
		background: var(--text-inverse);
	}

	.toggle-input:focus-visible + .toggle-track {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
