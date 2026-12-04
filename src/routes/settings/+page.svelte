<script lang="ts">
	import { enhance } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import { themeStore, type Theme } from '#lib/stores/theme.svelte';
	import { settingsStore } from '#lib/stores/settings.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let name = $state(data.profile.name);
	let username = $state(data.profile.username);
	let bio = $state(data.profile.bio);
	let avatar = $state(data.profile.image);
	let banner = $state(data.profile.banner);
	let bannerPreview = $state(data.profile.banner);
	let bannerFile = $state<File | null>(null);
	let saving = $state(false);
	let avatarInput = $state<HTMLInputElement>();
	let bannerInput = $state<HTMLInputElement>();

	let theme = $state<Theme>(data.settings.theme);
	let savingSettings = $state(false);

	$effect(() => {
		theme = data.settings.theme;
		settingsStore.sync(data.settings);
	});

	const themeOptions: { value: Theme; label: string; icon: 'sun' | 'moon' | 'monitor' }[] = [
		{ value: 'light', label: 'Светлая', icon: 'sun' },
		{ value: 'dark', label: 'Тёмная', icon: 'moon' },
		{ value: 'system', label: 'Как в системе', icon: 'monitor' }
	];

	async function copyProfileLink() {
		try {
			await navigator.clipboard.writeText(`${window.location.origin}/channel/${data.profile.id}`);
			toasts.success('Ссылка на профиль скопирована');
		} catch {
			toasts.error('Не удалось скопировать ссылку');
		}
	}

	function applyTheme(value: Theme) {
		theme = value;
		themeStore.setTheme(value);
	}

	const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
	const MAX_BANNER_SIZE = 20 * 1024 * 1024;

	const nameCooldown = $derived(data.profile.nameCooldown);
	const usernameCooldown = $derived(data.profile.usernameCooldown);

	$effect(() => {
		const preview = bannerPreview;
		return () => {
			if (preview.startsWith('blob:')) URL.revokeObjectURL(preview);
		};
	});

	function pickImage(kind: 'avatar' | 'banner') {
		(kind === 'avatar' ? avatarInput : bannerInput)?.click();
	}

	function loadImage(event: Event, kind: 'avatar' | 'banner') {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Файл хранится в состоянии (bannerFile / data URL для аватара), а не в DOM.
		// Очищаем инпут сразу, чтобы можно было выбрать тот же файл повторно и чтобы
		// в FormData не попал невалидный файл, если проверка ниже не пройдёт.
		input.value = '';
		if (!file) return;
		if (!file.type.startsWith('image/')) return toasts.error('Нужен файл изображения');
		if (kind === 'banner' && !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
			return toasts.error('Баннер: JPEG, PNG, WebP или AVIF');
		}

		if (kind === 'avatar') {
			if (file.size > MAX_AVATAR_SIZE) return toasts.error('Аватар больше 2 МБ');
			const reader = new FileReader();
			reader.onload = () => {
				avatar = String(reader.result);
			};
			reader.readAsDataURL(file);
		} else {
			if (file.size > MAX_BANNER_SIZE) return toasts.error('Баннер больше 20 МБ');
			bannerFile = file;
			bannerPreview = URL.createObjectURL(file);
		}
	}
</script>

<svelte:head>
	<title>Настроить канал — VueTube</title>
</svelte:head>

<div class="mx-auto max-w-[1120px] px-4 pt-7 pb-24 sm:px-6 2xl:max-w-[1400px] 2xl:px-8 fade-in">
	<div class="mb-6 flex flex-wrap items-center gap-3.5">
		<div class="flex h-12 w-12 items-center justify-center rounded-[15px] bg-(--bg-subtle) 2xl:h-14 2xl:w-14">
			<Icon name="settings" size={23} />
		</div>
		<div>
			<h1 class="font-display text-[28px] leading-tight font-extrabold tracking-[-0.03em] sm:text-[32px] 2xl:text-[36px]">Настроить канал</h1>
			<p class="mt-1 text-[13px] text-(--text-secondary) 2xl:text-[15px]">Профиль и ограничения вашего аккаунта</p>
		</div>
	</div>

	<nav class="settings-nav no-scrollbar mb-6 flex gap-1 overflow-x-auto rounded-[16px] bg-(--bg-elevated) p-1.5">
		<a href="#profile" class="settings-nav-item settings-nav-item-active"><Icon name="user" size={15} />Профиль</a>
		<a href="#privacy" class="settings-nav-item"><Icon name="eye" size={15} />Конфиденциальность</a>
		<a href="#display" class="settings-nav-item"><Icon name="monitor" size={15} />Контент и отображение</a>
		<a href="#activity" class="settings-nav-item"><Icon name="history" size={15} />Центр активности</a>
		<a href="#support" class="settings-nav-item"><Icon name="info" size={15} />Поддержка</a>
		<a href="#signin" class="settings-nav-item"><Icon name="login" size={15} />Вход в аккаунт</a>
	</nav>

	<section id="profile" class="overflow-hidden rounded-[24px] bg-(--bg-elevated) 2xl:rounded-[28px]">
		<div class="h-40 bg-(--bg-subtle) sm:h-48 2xl:h-60">
			{#if bannerPreview}
				<img src={bannerPreview} alt="" class="h-full w-full object-cover" />
			{/if}
		</div>

		<div class="flex flex-wrap items-end justify-between gap-4 px-5 pb-6 sm:px-8 2xl:px-10 2xl:pb-8">
			<div class="flex items-end gap-4">
				<div class="shrink-0">
					<Avatar {name} image={avatar} id={data.profile.id} size={84} openable />
				</div>
				<div class="min-w-0 pb-1">
					<h2 class="font-display truncate text-[22px] font-extrabold tracking-[-0.02em]">{name || 'Без названия'}</h2>
					<p class="mt-0.5 text-[13px] text-(--text-secondary)">@{username || 'username'}</p>
					{#if bio}
						<p class="mt-2 max-w-lg text-[13px] leading-relaxed text-(--text-secondary)">{bio}</p>
					{/if}
				</div>
			</div>
			<a href="/channel/{data.profile.id}" class="btn-secondary h-10 px-4 text-[13px]">
				<Icon name="external" size={16} />
				Открыть канал
			</a>
		</div>
	</section>

	<form
		method="post"
		action="?/save"
		enctype="multipart/form-data"
		use:enhance={({ formData }) => {
			// `use:enhance` отправляет нативный FormData формы, а файловый инпут
			// намеренно очищается после выбора. Добавляем выбранный файл вручную —
			// иначе сервер получает пустой bannerFile и перезаписывает баннер старым
			// значением из скрытого поля (или удаляет его).
			if (bannerFile) formData.set('bannerFile', bannerFile);
			else formData.delete('bannerFile');
			saving = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				saving = false;
				if (result.type === 'success' && typeof result.data?.banner === 'string') {
					banner = result.data.banner;
					bannerPreview = banner;
					bannerFile = null;
				}
			};
		}}
		class="mt-5 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7 2xl:rounded-[28px] 2xl:p-9"
	>
		<input type="hidden" name="image" value={avatar} />
		<input type="hidden" name="banner" value={banner} />
		<input bind:this={avatarInput} type="file" accept="image/*" class="hidden" onchange={(e) => loadImage(e, 'avatar')} />
		<input bind:this={bannerInput} type="file" name="bannerFile" accept="image/jpeg,image/png,image/webp,image/avif" class="hidden" onchange={(e) => loadImage(e, 'banner')} />

		<div class="mb-6 flex items-center gap-2.5">
			<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
				<Icon name="edit" size={16} />
			</div>
			<h2 class="font-display text-[17px] font-bold">Основная информация</h2>
		</div>

		<div class="flex flex-col gap-6">
			<label class="flex flex-col gap-2">
				<span class="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold">
					Никнейм
					{#if nameCooldown > 0}
						<span class="inline-flex items-center gap-1 rounded-[8px] bg-(--bg-subtle) px-2 py-1 text-[11px] font-medium text-(--text-tertiary)">
							<Icon name="lock" size={12} />
							ещё {nameCooldown} дн.
						</span>
					{:else}
						<span class="text-[11px] font-normal text-(--text-tertiary)">{name.length}/24</span>
					{/if}
				</span>
				<input bind:value={name} name="name" maxlength="24" class="field h-12 w-full px-4" placeholder="Только буквы, цифры и дефис" />
			</label>

			<label class="flex flex-col gap-2">
				<span class="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold">
					Юзернейм
					{#if usernameCooldown > 0}
						<span class="inline-flex items-center gap-1 rounded-[8px] bg-(--bg-subtle) px-2 py-1 text-[11px] font-medium text-(--text-tertiary)">
							<Icon name="lock" size={12} />
							ещё {usernameCooldown} дн.
						</span>
					{:else}
						<span class="text-[11px] font-normal text-(--text-tertiary)">{username.length}/20</span>
					{/if}
				</span>
				<div class="flex h-12 items-center rounded-[10px] border border-(--border) bg-(--bg-subtle) focus-within:border-(--accent) focus-within:ring-2 focus-within:ring-(--accent-soft)">
					<span class="pl-4 text-[14px] text-(--text-tertiary)">@</span>
					<input bind:value={username} name="username" maxlength="20" class="h-full min-w-0 flex-1 bg-transparent px-1 text-[14px] outline-none" placeholder="username" />
				</div>
				<span class="text-[12px] text-(--text-tertiary)">Латинские буквы, цифры, эмодзи и подчёркивание. Без пробелов.</span>
			</label>

			<label class="flex flex-col gap-2">
				<span class="flex items-center justify-between text-[13px] font-semibold">
					Описание
					<span class="text-[11px] font-normal text-(--text-tertiary)">{bio.length}/500</span>
				</span>
				<textarea bind:value={bio} name="bio" maxlength="500" rows="4" class="field h-auto w-full resize-none px-4 py-3" placeholder="Расскажите о своём канале"></textarea>
				<span class="text-[12px] text-(--text-tertiary)">Без эмодзи и специальных символов</span>
			</label>

			<div class="flex flex-wrap gap-2">
				<button type="button" class="btn-secondary h-10 px-4 text-[13px]" onclick={() => pickImage('avatar')}>
					<Icon name="camera" size={16} />
					Сменить аватар
				</button>
				<button type="button" class="btn-secondary h-10 px-4 text-[13px]" onclick={() => pickImage('banner')}>
					<Icon name="image" size={16} />
					Сменить баннер
				</button>
			</div>
			<p class="text-[12px] text-(--text-tertiary)">Баннер — до 20 МБ, аватар — до 2 МБ</p>
		</div>

		<div class="mt-8 flex flex-wrap items-center gap-3 border-t border-(--border) pt-6">
			<button type="submit" class="btn-primary h-11 px-6" disabled={saving}>
				<Icon name="check" size={18} />
				{saving ? 'Сохраняем...' : 'Сохранить'}
			</button>
			<a href="/" class="btn-secondary h-11 px-6">Отмена</a>

			{#if form?.profileSaved}
				<span class="ml-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-(--text-secondary)">
					<Icon name="check" size={15} />
					Сохранено
				</span>
			{:else if form?.message}
				<span class="ml-1 text-[13px] font-medium text-(--accent)">{form.message}</span>
			{/if}
		</div>
	</form>

	<section class="mt-5 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="mb-4 flex items-center gap-2.5">
			<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
				<Icon name="lock" size={16} />
			</div>
			<h2 class="font-display text-[17px] font-bold">Авторские права</h2>
			{#if data.copyright.strikes > 0}
				<span class="ml-auto rounded-[8px] bg-(--bg-subtle) px-2.5 py-1 text-[11px] font-bold">
					{data.copyright.strikes} / 3 предупреждений
				</span>
			{/if}
		</div>
		<p class="text-[12px] leading-relaxed text-(--text-secondary)">
			Загрузите эталонный файл — одинаковые видео других авторов будут заблокированы автоматически. Три предупреждения за 90 дней ведут к заморозке аккаунта.
		</p>

		{#if data.copyright.references.length > 0}
			<div class="mt-4 flex flex-col gap-2">
				{#each data.copyright.references as ref (ref.id)}
					<div class="flex items-center gap-3 rounded-[12px] bg-(--bg-subtle) px-3 py-2">
						<Icon name="check" size={14} />
						<span class="min-w-0 flex-1 truncate text-[12px] font-medium">{ref.title}</span>
						<span class="text-[11px] text-(--text-tertiary)">эталон</span>
					</div>
				{/each}
			</div>
		{/if}

		<form method="POST" action="?/registerCopyright" use:enhance class="mt-4 flex flex-wrap gap-2" enctype="multipart/form-data">
			<input type="text" name="title" class="field h-10 min-w-[180px] flex-1 px-3" placeholder="Название произведения" />
			<input type="file" name="reference" accept="video/*,audio/*" class="field h-10 w-full min-w-[180px] flex-1 px-3 text-[12px] sm:w-auto" required />
			<button type="submit" class="btn-secondary h-10 px-4 text-[12px]">Добавить эталон</button>
		</form>
	</section>

	<!-- Конфиденциальность -->
	<section id="privacy" class="mt-5 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="mb-4 flex items-center gap-2.5">
			<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
				<Icon name="eye" size={16} />
			</div>
			<h2 class="font-display text-[17px] font-bold">Конфиденциальность</h2>
		</div>

		<form
			method="post"
			action="?/saveSettings"
			use:enhance={() => {
				savingSettings = true;
				return async ({ result, update }) => {
					savingSettings = false;
					if (result.type === 'success') toasts.success('Настройки сохранены');
					await update();
				};
			}}
		>
			<h3 class="mb-2 flex items-center gap-2 text-[13px] font-bold">
				<Icon name="bell" size={15} /> Активность
			</h3>
			<div class="flex flex-col gap-2">
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Уведомления</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Новые видео от подписок в шапке</span>
					</span>
					<span class="toggle"><input type="checkbox" name="notifications" checked={data.settings.notifications} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<label class="flex items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Время и благополучие</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Лимит просмотра в день, минут (0 — без лимита)</span>
					</span>
					<input type="number" name="dailyLimit" min="0" max="1440" value={data.settings.dailyLimit} class="field h-9 w-24 px-2 text-center" />
				</label>
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Привязка аккаунтов семьи</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Общий доступ для близких аккаунтов</span>
					</span>
					<span class="toggle"><input type="checkbox" name="familyLinking" checked={data.settings.familyLinking} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
			</div>

			<div class="my-5 h-px bg-(--border)"></div>

			<h3 class="mb-2 flex items-center gap-2 text-[13px] font-bold">
				<Icon name="lock" size={15} /> Аккаунт
			</h3>
			<div class="flex flex-col gap-2">
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Безопасность и разрешения</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Уведомлять о входе и важных изменениях</span>
					</span>
					<span class="toggle"><input type="checkbox" name="securityAlerts" checked={data.settings.securityAlerts} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<div class="flex items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Поделиться профилем</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Ссылка на ваш канал</span>
					</span>
					<div class="flex items-center gap-2">
						<span class="toggle"><input type="checkbox" name="profileSharing" checked={data.settings.profileSharing} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
						<button type="button" class="btn-secondary h-8 px-3 text-[12px]" onclick={copyProfileLink}>
							<Icon name="copy" size={14} /> Копировать
						</button>
					</div>
				</div>
			</div>

			<div class="my-5 h-px bg-(--border)"></div>

			<h3 class="mb-2 flex items-center gap-2 text-[13px] font-bold">
				<Icon name="user" size={15} /> Видимость
			</h3>
			<div class="flex flex-col gap-2">
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Приватный аккаунт</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Ваши видео не попадут в общую ленту и поиск</span>
					</span>
					<span class="toggle"><input type="checkbox" name="privateAccount" checked={data.settings.privateAccount} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">История посещений профиля</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Показывать в центре активности</span>
					</span>
					<span class="toggle"><input type="checkbox" name="showHistory" checked={data.settings.showHistory} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<div class="rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<p class="text-[13px] font-semibold">Заблокированные аккаунты</p>
					{#if data.blocked.length === 0}
						<p class="mt-1 text-[12px] text-(--text-tertiary)">Никого не заблокировано</p>
					{:else}
						<div class="mt-2 flex flex-col gap-2">
							{#each data.blocked as item (item.id)}
								<div class="flex items-center gap-3 rounded-[10px] bg-(--bg-elevated) px-3 py-2">
									<Avatar name={item.name} image={item.image} id={item.id} size={28} />
									<span class="min-w-0 flex-1 truncate text-[13px] font-medium">{item.name}</span>
									<button
										type="submit"
										formaction="?/unblock"
										class="btn-secondary h-8 px-3 text-[12px]"
									>
										Разблокировать
									</button>
									<input type="hidden" name="userId" value={item.id} />
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</div>

			<div class="my-5 h-px bg-(--border)"></div>

			<h3 class="mb-2 flex items-center gap-2 text-[13px] font-bold">
				<Icon name="message" size={15} /> Взаимодействие
			</h3>
			<div class="flex flex-col gap-2">
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Комментарии</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Разрешить комментарии к вашим видео</span>
					</span>
					<span class="toggle"><input type="checkbox" name="comments" checked={data.settings.comments} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Упоминание</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Уведомлять, когда вас упоминают</span>
					</span>
					<span class="toggle"><input type="checkbox" name="mentions" checked={data.settings.mentions} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
				<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
					<span>
						<span class="block text-[13px] font-semibold">Загрузки</span>
						<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Отключение скачивания всех видео и роликов</span>
					</span>
					<span class="toggle"><input type="checkbox" name="downloads" checked={data.settings.downloads} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
				</label>
			</div>

			<div class="mt-6 flex flex-wrap items-center gap-3 border-t border-(--border) pt-5">
				<button type="submit" class="btn-primary h-10 px-5 text-[13px]" disabled={savingSettings}>
					<Icon name="check" size={17} />
					{savingSettings ? 'Сохраняем...' : 'Сохранить настройки'}
				</button>
				{#if form?.settingsSaved || form?.unblocked}
					<span class="text-[13px] font-medium text-(--text-secondary)">Сохранено</span>
				{:else if form?.message}
					<span class="text-[13px] font-medium text-(--accent)">{form.message}</span>
				{/if}
			</div>
		</form>
	</section>

	<!-- Контент и отображение -->
	<section id="display" class="mt-5 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="mb-4 flex items-center gap-2.5">
			<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
				<Icon name="monitor" size={16} />
			</div>
			<h2 class="font-display text-[17px] font-bold">Контент и отображение</h2>
		</div>

		<form method="post" action="?/saveSettings" use:enhance class="flex flex-col gap-4">
			<div>
				<p class="mb-2 text-[13px] font-semibold">Тема</p>
				<div class="flex flex-wrap gap-2">
					{#each themeOptions as option (option.value)}
						<label class="theme-option {theme === option.value ? 'theme-option-active' : ''}">
							<input
								type="radio"
								name="theme"
								value={option.value}
								checked={theme === option.value}
								onchange={() => applyTheme(option.value)}
								class="sr-only"
							/>
							<Icon name={option.icon} size={14} />
							{option.label}
						</label>
					{/each}
				</div>
				<p class="mt-2 text-[12px] text-(--text-tertiary)">
					Системная тема следует настройкам устройства автоматически.
				</p>
			</div>

			<div class="h-px bg-(--border)"></div>

			<h3 class="flex items-center gap-2 text-[13px] font-bold"><Icon name="music" size={15} /> Музыка</h3>
			<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
				<span>
					<span class="block text-[13px] font-semibold">Музыкальные видео</span>
					<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Показывать треки и подборки в рекомендациях</span>
				</span>
				<span class="toggle"><input type="checkbox" name="music" checked={data.settings.music} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
			</label>
			<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
				<span>
					<span class="block text-[13px] font-semibold">Автовоспроизведение</span>
					<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Следующее видео включается автоматически</span>
				</span>
				<span class="toggle"><input type="checkbox" name="autoplay" checked={data.settings.autoplay} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
			</label>
			<label class="flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-(--bg-subtle) px-3 py-2.5">
				<span>
					<span class="block text-[13px] font-semibold">Компактный режим</span>
					<span class="mt-0.5 block text-[12px] text-(--text-tertiary)">Меньше отступов в списках</span>
				</span>
				<span class="toggle"><input type="checkbox" name="compact" checked={data.settings.compact} class="toggle-input" /><span class="toggle-track"><span class="toggle-thumb"></span></span></span>
			</label>

			<div>
				<button type="submit" class="btn-primary h-10 px-5 text-[13px]">
					<Icon name="check" size={17} /> Сохранить отображение
				</button>
			</div>
		</form>
	</section>

	<!-- Центр активности -->
	<section id="activity" class="mt-5 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="mb-4 flex flex-wrap items-center gap-2.5">
			<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
				<Icon name="history" size={16} />
			</div>
			<h2 class="font-display text-[17px] font-bold">Центр активности</h2>
			<a href="/history" class="btn-secondary ml-auto h-9 px-4 text-[12px]">
				Вся история <Icon name="chevronRight" size={15} />
			</a>
		</div>

		<h3 class="mb-2 text-[13px] font-bold">История просмотра</h3>
		{#if data.activity.videos.length === 0}
			<p class="text-[12px] text-(--text-tertiary)">Вы ещё не смотрели видео.</p>
		{:else}
			<div class="flex flex-col gap-2">
				{#each data.activity.videos as video (video.id)}
					<a href={video.isShort ? `/shorts?v=${video.id}` : `/watch/${video.id}`} class="flex items-center gap-3 rounded-[12px] bg-(--bg-subtle) px-3 py-2 transition hover:bg-(--bg-hover)">
						<div class="h-9 w-16 shrink-0 overflow-hidden rounded-[8px] bg-(--bg-active)">
							{#if video.thumbnail}<img src={video.thumbnail} alt="" class="h-full w-full object-cover" />{/if}
						</div>
						<span class="min-w-0 flex-1 truncate text-[13px] font-medium">{video.title}</span>
						<span class="shrink-0 text-[11px] text-(--text-tertiary)">{video.watchedAt ? new Date(video.watchedAt).toLocaleDateString('ru-RU') : ''}</span>
					</a>
				{/each}
			</div>
		{/if}

		<div class="mt-5 grid gap-5 sm:grid-cols-2">
			<div>
				<h3 class="mb-2 text-[13px] font-bold">Просмотренные каналы</h3>
				{#if data.activity.channels.length === 0}
					<p class="text-[12px] text-(--text-tertiary)">Пока пусто</p>
				{:else}
					<div class="flex flex-col gap-2">
						{#each data.activity.channels as channel (channel.id)}
							<a href="/channel/{channel.id}" class="flex items-center gap-2.5 rounded-[10px] bg-(--bg-subtle) px-3 py-2">
								<Avatar name={channel.name} image={channel.image} id={channel.id} size={26} />
								<span class="min-w-0 flex-1 truncate text-[12px] font-medium">{channel.name}</span>
							</a>
						{/each}
					</div>
				{/if}
			</div>
			{#if data.settings.showHistory}
				<div>
					<h3 class="mb-2 text-[13px] font-bold">Посетители вашего профиля</h3>
					{#if data.activity.visitors.length === 0}
						<p class="text-[12px] text-(--text-tertiary)">Пока пусто</p>
					{:else}
						<div class="flex flex-col gap-2">
							{#each data.activity.visitors as visitor (visitor.id)}
								<a href="/channel/{visitor.id}" class="flex items-center gap-2.5 rounded-[10px] bg-(--bg-subtle) px-3 py-2">
									<Avatar name={visitor.name} image={visitor.image} id={visitor.id} size={26} />
									<span class="min-w-0 flex-1 truncate text-[12px] font-medium">{visitor.name}</span>
								</a>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		<form method="post" action="?/clearHistory" use:enhance class="mt-5 border-t border-(--border) pt-5">
			<button type="submit" class="btn-secondary h-10 px-4 text-[12px]">
				<Icon name="trash" size={15} /> Очистить историю
			</button>
			{#if form?.historyCleared}<span class="ml-3 text-[12px] text-(--text-secondary)">История очищена</span>{/if}
		</form>
	</section>

	<!-- Поддержка и справка -->
	<section id="support" class="mt-5 flex flex-wrap items-center gap-3 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
			<Icon name="info" size={16} />
		</div>
		<div class="min-w-0 flex-1">
			<h2 class="font-display text-[17px] font-bold">Поддержка и справка</h2>
			<p class="mt-1 text-[12px] text-(--text-secondary)">Ответы на вопросы и правила платформы</p>
		</div>
		<a href="/help" class="btn-secondary h-10 px-4 text-[12px]">Открыть справку <Icon name="external" size={15} /></a>
	</section>

	<!-- Вход в аккаунт -->
	<section id="signin" class="mt-5 flex flex-wrap items-center gap-3 rounded-[24px] bg-(--bg-elevated) p-5 sm:p-7">
		<div class="flex h-8 w-8 items-center justify-center rounded-[10px] bg-(--bg-subtle)">
			<Icon name="login" size={16} />
		</div>
		<div class="min-w-0 flex-1">
			<h2 class="font-display text-[17px] font-bold">Вход в аккаунт</h2>
			<p class="mt-1 text-[12px] text-(--text-secondary)">{data.profile.email ?? ''}</p>
		</div>
		<a href="/login" class="btn-secondary h-10 px-4 text-[12px]">Другой аккаунт</a>
		<form method="POST" action="/logout">
			<button type="submit" class="btn-secondary h-10 px-4 text-[12px]">
				<Icon name="logout" size={15} /> Сменить аккаунт / Выйти
			</button>
		</form>
	</section>
</div>

<style>
	.settings-nav {
		border: 1px solid var(--border);
		box-shadow: 0 6px 20px -14px rgb(0 0 0 / 0.7);
	}

	.settings-nav-item {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 7px;
		border-radius: 11px;
		padding: 8px 13px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		white-space: nowrap;
		transition:
			background-color 0.22s cubic-bezier(0.16, 1, 0.3, 1),
			color 0.22s ease,
			transform 0.22s cubic-bezier(0.16, 1, 0.3, 1),
			box-shadow 0.22s ease;
	}

	.settings-nav-item:hover {
		background: var(--bg-hover);
		color: var(--text);
		transform: translateY(-1px);
	}

	.settings-nav-item:active {
		transform: scale(0.97);
	}

	.settings-nav-item-active {
		background: linear-gradient(135deg, rgb(255 255 255 / 0.13), rgb(255 255 255 / 0.05));
		color: var(--text);
		box-shadow:
			inset 0 0 0 1px rgb(255 255 255 / 0.07),
			0 6px 16px -10px rgb(255 255 255 / 0.45);
	}

	:global(:root.light) .settings-nav-item-active {
		background: rgb(0 0 0 / 0.075);
		box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.07);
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
		width: 40px;
		height: 22px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--bg-active);
		padding: 2px;
		transition:
			background-color 0.25s ease,
			border-color 0.25s ease,
			box-shadow 0.25s ease;
	}

	.toggle:hover .toggle-track {
		box-shadow: 0 0 0 3px var(--accent-soft);
	}

	.toggle-thumb {
		display: block;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--text-tertiary);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
		transition:
			transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1),
			background-color 0.25s ease;
	}

	.toggle-input:checked + .toggle-track {
		background: var(--accent);
		border-color: var(--accent);
	}

	.toggle-input:checked + .toggle-track .toggle-thumb {
		transform: translateX(18px);
		background: var(--text-inverse);
	}

	.toggle-input:focus-visible + .toggle-track {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.theme-option {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		border: 1px solid var(--border-strong);
		border-radius: 12px;
		background: var(--bg-subtle);
		padding: 8px 14px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
		transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.theme-option:hover {
		background: var(--bg-hover);
		color: var(--text);
		transform: translateY(-1px);
	}

	.theme-option-active {
		background: linear-gradient(135deg, rgb(255 255 255 / 0.13), rgb(255 255 255 / 0.05));
		border-color: rgb(255 255 255 / 0.14);
		color: var(--text);
		box-shadow: 0 8px 20px -12px rgb(255 255 255 / 0.5);
	}

	:global(:root.light) .theme-option-active {
		background: rgb(0 0 0 / 0.07);
		border-color: rgb(0 0 0 / 0.12);
		box-shadow: 0 8px 20px -12px rgb(0 0 0 / 0.45);
	}
</style>
