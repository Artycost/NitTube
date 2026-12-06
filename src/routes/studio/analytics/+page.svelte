<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import StudioIcon from '#lib/components/StudioIcon.svelte';
	import StudioShell from '#lib/components/StudioShell.svelte';
	import { invalidateAll } from '$app/navigation';
	import { formatCompact, formatDateShort, formatDuration, formatViews, timeAgo } from '#lib/utils/format';
	import { settingsStore } from '#lib/stores/settings.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const analytics = $derived(data.analytics);
	const tab = $derived(data.tab);
	let deleting = $state<string | null>(null);

	async function deleteVideo(id: string) {
		if (!confirm('Удалить видео? Это действие нельзя отменить.')) return;
		deleting = id;
		const res = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
		deleting = null;
		if (res.ok) await invalidateAll();
	}

	let range = $state(28);
	let contentFilter = $state<'all' | 'video' | 'short'>('all');
	let feedbackTab = $state<'comments' | 'chat'>('comments');
	let feedbackText = $state('');
	let sendingFeedback = $state(false);
	let chartHover = $state<number | null>(null);
	let chartMetric = $state<'views' | 'watchSeconds'>('views');

	const tabs = [
		{ id: 'overview', label: 'Обзор', icon: 'bar_chart' },
		{ id: 'content', label: 'Контент', icon: 'video_library' },
		{ id: 'reach', label: 'Охват', icon: 'language' },
		{ id: 'engagement', label: 'Вовлечённость', icon: 'thumb_up' },
		{ id: 'audience', label: 'Аудитория', icon: 'groups' }
	] as const;

	const ranges = [
		{ value: 7, label: '7 дней' },
		{ value: 28, label: '28 дней' },
		{ value: 90, label: '90 дней' },
		{ value: 0, label: 'Всё время' }
	] as const;

	const rangeKey = $derived((range === 0 ? 'all' : String(range)) as '7' | '28' | '90' | 'all');
	const m = $derived(analytics.ranges[rangeKey]);
	const totals = $derived(analytics.totals);
	const rangeLabel = $derived(range === 0 ? 'всё время' : `${range} дн.`);
	const summaryLabel = $derived(range === 0 ? 'за всё время' : `за ${range} дней`);

	const series = $derived(m.daily);
	const chartTotal = $derived(series.reduce((total, day) => total + day[chartMetric], 0));
	const chartBuckets = $derived.by(() => {
		const size = range === 90 ? 7 : range === 0 ? Math.max(1, Math.ceil(series.length / 24)) : 1;
		const buckets: { start: string; end: string; views: number; watchSeconds: number }[] = [];
		for (let i = 0; i < series.length; i += size) {
			const days = series.slice(i, i + size);
			buckets.push({
				start: days[0].date,
				end: days[days.length - 1].date,
				views: days.reduce((total, day) => total + day.views, 0),
				watchSeconds: days.reduce((total, day) => total + day.watchSeconds, 0)
			});
		}
		return buckets;
	});
	const chartMax = $derived(Math.max(1, ...chartBuckets.map((bucket) => bucket[chartMetric])));
	const chartScale = $derived(chartMax <= 1 ? 1 : Math.ceil(chartMax / 2) * 2);
	const chartStep = $derived(730 / Math.max(1, chartBuckets.length));
	const chartBarWidth = $derived(Math.min(42, Math.max(5, chartStep * 0.68)));
	const topVideoMax = $derived(Math.max(1, ...m.videos.map((v) => v.views)));
	const filteredVideos = $derived(
		contentFilter === 'all'
			? m.videos
			: m.videos.filter((v) => (contentFilter === 'short' ? v.isShort : !v.isShort))
	);
	const hoverPoint = $derived(chartHover !== null ? chartBuckets[chartHover] : null);
	const recentSubscribers = $derived(
		range === 0
			? analytics.recentSubscribers
			: analytics.recentSubscribers.filter(
					(sub) => new Date(sub.createdAt).getTime() >= Date.now() - range * 86_400_000
				)
	);
	const topLiked = $derived([...m.videos].sort((a, b) => b.likes - a.likes).slice(0, 5));

	const cards = $derived([
		{
			label: 'Просмотры',
			value: formatCompact(m.views),
			icon: 'visibility' as const,
			hint: range === 0 ? 'за всё время' : `за ${range} дн.`,
			trend: change(m.views, m.previous?.views ?? null)
		},
		{
			label: 'Подписчики',
			value: formatCompact(totals.subscribers),
			icon: 'groups' as const,
			hint: m.subscribersGained > 0 ? `+${formatCompact(m.subscribersGained)} за период` : 'на канале',
			trend: change(m.subscribersGained, m.previous?.subscribersGained ?? null)
		},
		{
			label: 'Лайки',
			value: formatCompact(m.likes),
			icon: 'thumb_up' as const,
			hint: m.dislikes ? `${formatCompact(m.dislikes)} дизлайков` : 'реакции зрителей',
			trend: change(m.likes, m.previous?.likes ?? null)
		},
		{
			label: 'Комментарии',
			value: formatCompact(m.comments),
			icon: 'chat_bubble_outline' as const,
			hint: 'от зрителей',
			trend: change(m.comments, m.previous?.comments ?? null)
		}
	]);

	function change(current: number, previous: number | null): number | null {
		if (previous === null) return null;
		if (previous === 0) return current > 0 ? 100 : 0;
		return Math.round(((current - previous) / previous) * 100);
	}

	function trendClass(value: number | null): string {
		if (value === null || value === 0) return 'is-flat';
		return value > 0 ? 'is-up' : 'is-down';
	}

	function trendText(value: number | null): string {
		if (value === null) return '—';
		if (value === 0) return '0%';
		return `${value > 0 ? '+' : ''}${value}%`;
	}

	function onChartMove(event: PointerEvent) {
		if (chartBuckets.length === 0) return;
		const rect = (event.currentTarget as SVGRectElement).getBoundingClientRect();
		const ratio = Math.max(0, Math.min(0.999, (event.clientX - rect.left) / rect.width));
		chartHover = Math.floor(ratio * chartBuckets.length);
	}

	function metaFor(value: string) {
		switch (value) {
			case 'content':
				return { title: 'Контент', subtitle: 'Видео, Shorts и публикации канала' };
			case 'reach':
				return { title: 'Аналитика канала', subtitle: 'Охват, вовлечённость и аудитория' };
			case 'engagement':
				return { title: 'Вовлечённость', subtitle: 'Как зрители взаимодействуют с контентом' };
			case 'audience':
				return { title: 'Аудитория', subtitle: 'Кто смотрит ваш канал' };
			case 'comments':
				return { title: 'Отзывы', subtitle: 'Комментарии и чат ваших трансляций' };
			case 'subtitles':
				return { title: 'Субтитры', subtitle: 'Управляйте субтитрами к видео' };
			case 'copyright':
				return { title: 'Авторские права', subtitle: 'Предупреждения и нарушения сообщества' };
			case 'monetization':
				return { title: 'Монетизация', subtitle: 'Доход и условия монетизации' };
			case 'customization':
				return { title: 'Настройка канала', subtitle: 'Оформление и брендинг канала' };
			case 'audio':
				return { title: 'Аудиотека', subtitle: 'Музыка и звуковые эффекты для видео' };
			case 'feedback':
				return { title: 'Отправить отзыв', subtitle: 'Помогите сделать Студию лучше' };
			default:
				return { title: 'Панель управления каналом', subtitle: 'Всё о вашем канале в одном месте' };
		}
	}

	const meta = $derived(metaFor(tab));
	const activeNav = $derived(
		tab === 'overview'
			? 'overview'
			: tab === 'content'
				? 'content'
				: ['reach', 'engagement', 'audience'].includes(tab)
					? 'analytics'
					: tab
	);
	const showTabs = $derived(['overview', 'content', 'reach', 'engagement', 'audience'].includes(tab));
	const showRange = $derived(['overview', 'reach', 'engagement', 'audience'].includes(tab));

	function sendFeedback() {
		if (!feedbackText.trim() || sendingFeedback) return;
		sendingFeedback = true;
		setTimeout(() => {
			sendingFeedback = false;
			feedbackText = '';
			toasts.success('Спасибо! Отзыв отправлен.');
		}, 450);
	}
</script>

<svelte:head>
	<title>{meta.title} — VueTube Studio</title>
</svelte:head>

<StudioShell user={data.studioUser} active={activeNav}>
	<div class="studio-page">
		<div class="studio-page-head">
			<div class="min-w-0">
				<p class="studio-eyebrow">Студия</p>
				<h1 class="studio-title">{meta.title}</h1>
				<p class="studio-subtitle">{meta.subtitle}</p>
			</div>

			<div class="studio-page-actions">
				{#if showRange}
					<div class="studio-range">
						{#each ranges as r (r.value)}
							<button
								type="button"
								class="studio-range-btn"
								class:active={range === r.value}
								onclick={() => (range = r.value)}
							>
								{r.label}
							</button>
						{/each}
					</div>
				{/if}
				<a href="/upload" class="studio-round-btn" aria-label="Загрузить видео" title="Загрузить видео">
					<StudioIcon name="upload" size={19} />
				</a>
				<a href="/settings" class="studio-round-btn" aria-label="Настроить канал" title="Настроить канал">
					<StudioIcon name="settings" size={19} />
				</a>
			</div>
		</div>

		{#if showTabs}
			<div class="studio-tabs-scroll no-scrollbar">
				<div class="studio-tabs">
					{#each tabs as t (t.id)}
						<a href="/studio/analytics?tab={t.id}" class="studio-tab" class:active={tab === t.id}>
							<StudioIcon name={t.icon} size={17} />
							{t.label}
						</a>
					{/each}
				</div>
			</div>
		{/if}

		{#key tab}
			<div class="studio-tab-panel">
				{#if tab === 'overview'}
					<div class="dashboard-grid">
				<section class="studio-card card-violations">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Нарушения</h2>
						<span class="studio-icon-badge"><StudioIcon name="check_circle" size={18} /></span>
					</div>
					<p class="text-[13px] leading-relaxed text-(--text-secondary)">
						Действительные предупреждения о нарушениях сообщества
					</p>
					<span class="mt-5 inline-flex items-center gap-1.5 rounded-[9px] bg-(--bg-subtle) px-3 py-1.5 text-[11px] font-semibold text-(--text-secondary)">
						<StudioIcon name="check" size={14} />
						Нарушений нет
					</span>
				</section>

				<section class="studio-card card-channel">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Аналитика по каналу</h2>
						<a href="/studio/analytics?tab=reach" class="text-[12px] font-semibold text-(--text-secondary) transition hover:text-(--text)">
							Подробнее →
						</a>
					</div>
					<p class="text-[12px] text-(--text-tertiary)">Подписчики</p>
					<p class="font-display mt-1 text-[36px] leading-none font-extrabold tracking-[-0.03em] tabular-nums">
						{formatCompact(totals.subscribers)}
					</p>
					<div class="hairline my-5"></div>
					<p class="mb-3 text-[12px] font-semibold text-(--text-tertiary)">Сводные данные {summaryLabel}</p>
					<div class="flex flex-col gap-3 text-[13px]">
						<div class="flex items-center justify-between"><span class="text-(--text-secondary)">Просмотры</span><strong class="tabular-nums">{formatCompact(m.views)}</strong></div>
						<div class="flex items-center justify-between"><span class="text-(--text-secondary)">Время просмотра</span><strong class="tabular-nums">{formatDuration(m.watchSeconds)}</strong></div>
					</div>
					<div class="hairline my-5"></div>
					<p class="mb-3 text-[12px] font-semibold text-(--text-tertiary)">Самый популярный контент</p>
					{#if m.videos.length > 0}
						<div class="flex flex-col gap-3">
							{#each m.videos.slice(0, 3) as video (video.id)}
								<a href="/watch/{video.id}" class="flex items-center gap-3 rounded-[12px] bg-(--bg-subtle) p-2 transition hover:bg-(--bg-hover)">
									{#if video.thumbnail}<img src={video.thumbnail} alt="" class="h-10 w-16 shrink-0 rounded-[7px] object-cover" />{:else}<span class="h-10 w-16 shrink-0 rounded-[7px] bg-(--bg-active)"></span>{/if}
									<span class="min-w-0 flex-1 truncate text-[12px] font-medium">{video.title}</span>
									<span class="shrink-0 text-[12px] font-bold tabular-nums">{formatCompact(video.views)}</span>
								</a>
							{/each}
						</div>
					{:else}
						<p class="text-[13px] text-(--text-tertiary)">Пока нет контента</p>
					{/if}
					<a href="/studio/analytics?tab=reach" class="btn-secondary mt-5 h-9 w-full text-[12px]">Перейти к статистике канала</a>
				</section>

				<section class="studio-card card-ideas">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Идеи для вас</h2>
						<span class="studio-icon-badge"><StudioIcon name="auto_awesome" size={18} /></span>
					</div>
					<p class="text-[13px] font-semibold">Продолжайте публиковать видео</p>
					<p class="mt-2 text-[13px] leading-relaxed text-(--text-secondary)">
						Регулярные загрузки помогают аудитории возвращаться на ваш канал. Начните с Shorts или полного видео.
					</p>
					<a href="/upload" class="btn-secondary mt-5 h-9 w-full text-[12px]">
						<StudioIcon name="upload" size={15} />
						Создать видео
					</a>
				</section>

				<section class="studio-card card-performance">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Эффективность видео</h2>
						<a href="/studio/analytics?tab=content" class="text-[12px] font-semibold text-(--text-secondary) transition hover:text-(--text)">Все видео →</a>
					</div>
					{#if m.videos.length > 0}
						{@const lead = m.videos[0]}
						<div class="flex gap-3">
							{#if lead.thumbnail}<img src={lead.thumbnail} alt="" class="h-[86px] w-[140px] shrink-0 rounded-[10px] object-cover" />{:else}<span class="h-[86px] w-[140px] shrink-0 rounded-[10px] bg-(--bg-subtle)"></span>{/if}
							<div class="min-w-0">
								<p class="line-clamp-2 text-[13px] font-semibold">{lead.title}</p>
								<div class="mt-2 flex flex-wrap gap-3 text-[11px] text-(--text-secondary)">
									<span class="inline-flex items-center gap-1"><StudioIcon name="visibility" size={13} />{formatCompact(lead.views)}</span>
									<span class="inline-flex items-center gap-1"><StudioIcon name="chat_bubble_outline" size={13} />{formatCompact(lead.comments)}</span>
									<span class="inline-flex items-center gap-1"><StudioIcon name="thumb_up" size={13} />{formatCompact(lead.likes)}</span>
								</div>
							</div>
						</div>
						<a href="/studio/analytics?tab=engagement" class="btn-secondary mt-4 h-9 w-full text-[12px]">Анализ результатов этого видео</a>
					{:else}
						<p class="text-[13px] text-(--text-tertiary)">Загрузите видео, чтобы увидеть эффективность</p>
					{/if}
				</section>

				<section class="studio-card card-news">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Новости</h2>
						<span class="studio-icon-badge"><StudioIcon name="campaign" size={18} /></span>
					</div>
					<p class="text-[13px] font-semibold">Ваш канал на VueTube</p>
					<p class="mt-2 text-[13px] leading-relaxed text-(--text-secondary)">
						Здесь появятся обновления платформы, советы авторам и важные уведомления.
					</p>
					<span class="mt-5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-(--text-tertiary)">
						<StudioIcon name="info" size={14} />
						Обновления для авторов
					</span>
				</section>

				<section class="studio-card card-comments">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Комментарии</h2>
						<a href="/studio/analytics?tab=comments" class="text-[12px] font-semibold text-(--text-secondary) transition hover:text-(--text)">Все →</a>
					</div>
					{#if analytics.recentComments.length > 0}
						<div class="flex flex-col gap-3">
							{#each analytics.recentComments as comment (comment.id)}
								<a href="/watch/{comment.videoId}" class="flex gap-3 rounded-[12px] p-1 transition hover:bg-(--bg-subtle)">
									<Avatar name={comment.author} image={comment.image} id={comment.author} size={32} />
									<div class="min-w-0">
										<p class="flex items-center gap-2 text-[12px]"><strong class="truncate">{comment.author}</strong><span class="text-(--text-tertiary)">{timeAgo(comment.createdAt)}</span></p>
										<p class="mt-0.5 line-clamp-2 text-[12px] text-(--text-secondary)">{comment.content}</p>
										<p class="mt-1 truncate text-[11px] text-(--text-tertiary)">к видео «{comment.videoTitle}»</p>
									</div>
								</a>
							{/each}
						</div>
					{:else}
						<p class="text-[13px] text-(--text-tertiary)">Комментариев пока нет</p>
					{/if}
				</section>

				<section class="studio-card card-published">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[16px] font-bold">Опубликованные видео</h2>
						<a href="/studio/analytics?tab=content" class="text-[12px] font-semibold text-(--text-secondary) transition hover:text-(--text)">Перейти к видео →</a>
					</div>
					{#if m.videos.length > 0}
						<div class="flex flex-col gap-2">
							{#each m.videos.slice(0, 4) as video (video.id)}
								<a href="/watch/{video.id}" class="flex items-center gap-3 rounded-[12px] p-1 transition hover:bg-(--bg-subtle)">
									{#if video.thumbnail}<img src={video.thumbnail} alt="" class="h-10 w-16 shrink-0 rounded-[7px] object-cover" />{:else}<span class="h-10 w-16 shrink-0 rounded-[7px] bg-(--bg-active)"></span>{/if}
									<div class="min-w-0 flex-1">
										<p class="truncate text-[12px] font-medium">{video.title}</p>
										<p class="mt-0.5 text-[11px] text-(--text-tertiary)">{formatDuration(video.duration)} · {formatCompact(video.views)} просмотров</p>
									</div>
									<StudioIcon name="chevron_right" size={15} class="text-(--text-tertiary)" />
								</a>
							{/each}
						</div>
					{:else}
						<p class="text-[13px] text-(--text-tertiary)">Нет опубликованных видео</p>
					{/if}
				</section>
			</div>
		{:else if tab === 'content'}
			<section class="studio-card !p-0">
				<div class="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
					<div>
						<h2 class="font-display text-[17px] font-bold">Контент на канале</h2>
						<p class="mt-1 text-[12px] text-(--text-tertiary)">{totals.videos} видео</p>
					</div>
					<div class="flex gap-1 rounded-[12px] bg-(--bg-subtle) p-1">
						{#each [{ id: 'all', label: 'Все' }, { id: 'video', label: 'Видео' }, { id: 'short', label: 'Shorts' }] as f (f.id)}
							<button
								type="button"
								class="rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition {contentFilter === f.id ? 'bg-(--bg-active) text-(--text)' : 'text-(--text-tertiary) hover:text-(--text)'}"
								onclick={() => (contentFilter = f.id as typeof contentFilter)}
							>
								{f.label}
							</button>
						{/each}
					</div>
				</div>
				{#if filteredVideos.length > 0}
					<div class="overflow-x-auto no-scrollbar">
						<table class="w-full min-w-[640px] text-left text-[13px]">
							<thead>
								<tr class="border-y border-(--border) text-[11px] font-semibold tracking-wide text-(--text-tertiary) uppercase">
									<th class="px-5 py-3 font-semibold sm:px-6">Видео</th>
									<th class="px-3 py-3 text-right font-semibold">Просмотры</th>
									<th class="px-3 py-3 text-right font-semibold">Лайки</th>
									<th class="px-3 py-3 text-right font-semibold">Комментарии</th>
									<th class="px-5 py-3 text-right font-semibold sm:px-6">Дата</th>
									<th class="px-3 py-3 text-right font-semibold">Действия</th>
								</tr>
							</thead>
							<tbody>
								{#each filteredVideos as video (video.id)}
									<tr class="border-b border-(--border) transition-colors duration-200 last:border-0 hover:bg-(--bg-subtle)">
										<td class="px-5 py-3.5 sm:px-6">
											<a href="/watch/{video.id}" class="flex items-center gap-3">
												{#if video.thumbnail}<img src={video.thumbnail} alt="" class="h-11 w-18 shrink-0 rounded-[8px] object-cover" />{:else}<span class="flex h-11 w-18 shrink-0 items-center justify-center rounded-[8px] bg-(--bg-subtle)"><StudioIcon name="play_arrow" size={15} /></span>{/if}
												<span class="min-w-0">
													<span class="block max-w-[320px] truncate font-semibold">{video.title}</span>
													<span class="mt-0.5 block text-[11px] text-(--text-tertiary)">{formatDuration(video.duration)} · {video.quality ?? 'авто'}</span>
												</span>
											</a>
										</td>
										<td class="px-3 py-3.5 text-right font-semibold tabular-nums">{formatCompact(video.views)}</td>
										<td class="px-3 py-3.5 text-right tabular-nums text-(--text-secondary)">{formatCompact(video.likes)}</td>
										<td class="px-3 py-3.5 text-right tabular-nums text-(--text-secondary)">{formatCompact(video.comments)}</td>
										<td class="px-5 py-3.5 text-right whitespace-nowrap text-(--text-tertiary) sm:px-6">{formatDateShort(video.createdAt)}</td>
										<td class="px-3 py-3.5">
											<div class="flex items-center justify-end gap-1">
												<a href="/edit/{video.id}" class="action-btn" title="Изменить"><StudioIcon name="edit" size={15} /></a>
												{#if settingsStore.values.downloads}
													<a href={video.videoUrl} download class="action-btn" title="Скачать"><StudioIcon name="download" size={15} /></a>
												{/if}
												<button class="action-btn" onclick={() => deleteVideo(video.id)} disabled={deleting === video.id} title="Удалить"><StudioIcon name="delete" size={15} /></button>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<p class="px-5 py-12 text-center text-[13px] text-(--text-tertiary) sm:px-6">Нет видео в этой категории</p>
				{/if}
			</section>
		{:else if tab === 'reach'}
			<div class="stats-grid">
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Просмотры</span><p class="stat-value">{formatCompact(m.views)}</p><p class="stat-hint">{range === 0 ? 'всего на канале' : `за ${range} дн.`}</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Уникальные зрители</span><p class="stat-value">{formatCompact(m.uniqueViewers)}</p><p class="stat-hint">посмотрели хотя бы одно видео</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Подписчики</span><p class="stat-value">{formatCompact(totals.subscribers)}</p><p class="stat-hint">текущая аудитория</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Среднее на видео</span><p class="stat-value">{m.videos.length ? formatCompact(Math.round(m.views / m.videos.length)) : '0'}</p><p class="stat-hint">просмотров на публикацию</p></div>
			</div>
			<section class="studio-card mt-5">
				<div class="mb-5 flex items-start justify-between gap-3">
					<div><h2 class="font-display text-[17px] font-bold">Динамика канала</h2><p class="mt-1 text-[12px] text-(--text-tertiary)">Просмотр подтверждается после 3–30 секунд воспроизведения, для Shorts порог не выше 10 секунд · график показывает подтверждённые сессии</p></div>
					<div class="flex shrink-0 items-center gap-2">
						<div class="studio-range">
							<button class="studio-range-btn" class:active={chartMetric === 'views'} onclick={() => (chartMetric = 'views')}>Просмотры</button>
							<button class="studio-range-btn" class:active={chartMetric === 'watchSeconds'} onclick={() => (chartMetric = 'watchSeconds')}>Время</button>
						</div>
						<span class="rounded-[10px] bg-(--bg-subtle) px-3 py-1.5 text-[12px] font-semibold text-(--text-secondary)">{chartMetric === 'views' ? formatCompact(chartTotal) : formatDuration(chartTotal)}</span>
					</div>
				</div>
				{#if chartTotal > 0}
					<div class="chart-wrap">
						<div class="chart-y-labels" aria-hidden="true">
							<span>{chartMetric === 'views' ? formatCompact(chartScale) : formatDuration(chartScale)}</span>
							{#if chartScale > 1}<span>{chartMetric === 'views' ? formatCompact(chartScale / 2) : formatDuration(chartScale / 2)}</span>{/if}
							<span>0</span>
						</div>
						<svg viewBox="0 0 800 210" preserveAspectRatio="none" class="chart-svg" role="img" aria-label={chartMetric === 'views' ? 'Просмотры по дням' : 'Время просмотра по дням'}>
							{#each chartScale > 1 ? [35, 112.5, 190] : [35, 190] as y}<line x1="56" y1={y} x2="790" y2={y} stroke="var(--border-strong)" stroke-width="1" stroke-dasharray={y === 190 ? undefined : '4 6'} />{/each}
							{#each chartBuckets as bucket, i}
								{@const value = bucket[chartMetric]}
								{@const height = value > 0 ? Math.max(5, (value / chartScale) * 155) : 0}
								<rect x={56 + (i + 0.5) * chartStep - chartBarWidth / 2} y={190 - height} width={chartBarWidth} height={height} rx={Math.min(5, chartBarWidth / 3)} fill="var(--text)" opacity={chartHover === null || chartHover === i ? 0.92 : 0.35} class="chart-bar" />
							{/each}
							{#if hoverPoint}
								<line x1={56 + ((chartHover ?? 0) + 0.5) * chartStep} y1="28" x2={56 + ((chartHover ?? 0) + 0.5) * chartStep} y2="190" stroke="var(--text-secondary)" stroke-width="1" stroke-dasharray="3 5" />
							{/if}
							<rect
								x="56"
								y="0"
								width="734"
								height="210"
								fill="transparent"
								role="presentation"
								aria-hidden="true"
								onpointermove={onChartMove}
								onpointerleave={() => (chartHover = null)}
							/>
						</svg>
						{#if hoverPoint}
							<div
								class="chart-tip"
								style="left:{Math.min(88, Math.max(12, ((56 + ((chartHover ?? 0) + 0.5) * chartStep) / 800) * 100))}%"
							>
								<span>{formatDateShort(hoverPoint.start)}{hoverPoint.start !== hoverPoint.end ? ` — ${formatDateShort(hoverPoint.end)}` : ''}</span>
								<strong>{chartMetric === 'views' ? formatViews(hoverPoint.views) : formatDuration(hoverPoint.watchSeconds)}</strong>
							</div>
						{/if}
						<div class="chart-axis">
							<span>{formatDateShort(chartBuckets[0].start)}</span>
							<span>{formatDateShort(chartBuckets[Math.floor(chartBuckets.length / 2)].start)}</span>
							<span>{formatDateShort(chartBuckets[chartBuckets.length - 1].end)}</span>
						</div>
					</div>
				{:else}
					<div class="flex h-[200px] items-center justify-center text-[13px] text-(--text-tertiary)">Нет данных за период</div>
				{/if}
			</section>
			<section class="studio-card mt-5">
				<h2 class="font-display text-[17px] font-bold">Охват по видео</h2>
				<div class="mt-6 flex flex-col gap-5">
					{#each m.videos as video, i (video.id)}
						<div>
							<div class="mb-2 flex items-baseline justify-between gap-3"><span class="min-w-0 truncate text-[13px] font-medium">{String(i + 1).padStart(2, '0')} {video.title}</span><span class="shrink-0 text-[12px] font-semibold tabular-nums text-(--text-secondary)">{formatCompact(video.views)}</span></div>
							<div class="h-2 overflow-hidden rounded-full bg-(--bg-subtle)"><div class="bar h-full rounded-full bg-(--text-secondary)" style="width:{(video.views / topVideoMax) * 100}%"></div></div>
						</div>
					{/each}
				</div>
			</section>
		{:else if tab === 'engagement'}
			<div class="stats-grid">
				{#each cards as card (card.label)}
					<div class="stat-card">
						<div class="flex items-start justify-between"><span class="text-[13px] font-medium text-(--text-secondary)">{card.label}</span><span class="studio-icon-badge !h-9 !w-9"><StudioIcon name={card.icon} size={18} /></span></div>
						<p class="font-display mt-4 text-[30px] leading-none font-extrabold tracking-[-0.03em] tabular-nums">{card.value}</p>
						<div class="mt-2 flex flex-wrap items-center gap-2">
							<p class="text-[12px] text-(--text-tertiary)">{card.hint}</p>
							{#if card.trend !== null}
								<span class="trend {trendClass(card.trend)}">{trendText(card.trend)}</span>
							{/if}
						</div>
					</div>
				{/each}
			</div>
			<div class="mt-5 grid gap-5 lg:grid-cols-2">
				<section class="studio-card">
					<h2 class="font-display text-[17px] font-bold">Удержание аудитории</h2>
					<div class="mt-7 flex flex-col gap-6">
						<div><div class="mb-2 flex justify-between text-[13px]"><span class="text-(--text-secondary)">Досмотрено</span><span class="font-bold tabular-nums">{m.avgViewPercent}%</span></div><div class="h-2 rounded-full bg-(--bg-subtle)"><div class="bar h-full rounded-full bg-(--text)" style="width:{m.avgViewPercent}%"></div></div></div>
						<div><div class="mb-2 flex justify-between text-[13px]"><span class="text-(--text-secondary)">Лайк / просмотр</span><span class="font-bold tabular-nums">{m.likeRatio}%</span></div><div class="h-2 rounded-full bg-(--bg-subtle)"><div class="bar h-full rounded-full bg-(--text-secondary)" style="width:{Math.min(100, m.likeRatio * 4)}%"></div></div></div>
					</div>
					<div class="mt-7 grid grid-cols-2 gap-3 border-t border-(--border) pt-6">
						<div class="mini-box"><span>Сеансов</span><strong>{formatCompact(m.sessions)}</strong></div>
						<div class="mini-box"><span>Завершено</span><strong>{formatCompact(m.completed)}</strong></div>
						<div class="mini-box"><span>Реакций</span><strong>{formatCompact(m.likes + m.dislikes)}</strong></div>
						<div class="mini-box"><span>Ответов</span><strong>{formatCompact(m.comments)}</strong></div>
					</div>
				</section>
				<section class="studio-card">
					<h2 class="font-display text-[17px] font-bold">Самые популярные</h2>
					<div class="mt-6 flex flex-col gap-4">
						{#each topLiked as video (video.id)}
							<a href="/watch/{video.id}" class="flex items-center gap-3 rounded-[13px] bg-(--bg-subtle) p-2.5 transition hover:bg-(--bg-hover)">
								{#if video.thumbnail}<img src={video.thumbnail} alt="" class="h-11 w-[72px] rounded-[8px] object-cover" />{:else}<span class="h-11 w-[72px] rounded-[8px] bg-(--bg-active)"></span>{/if}
								<span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-semibold">{video.title}</span><span class="mt-0.5 block text-[11px] text-(--text-tertiary)">{formatViews(video.views)}</span></span>
								<span class="shrink-0 text-[12px] font-bold tabular-nums">{formatCompact(video.likes)}</span>
							</a>
						{/each}
					</div>
				</section>
			</div>
		{:else if tab === 'audience'}
			<div class="stats-grid">
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Подписчики</span><p class="stat-value">{formatCompact(totals.subscribers)}</p><p class="stat-hint">всего на канале</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Зрители</span><p class="stat-value">{formatCompact(m.uniqueViewers)}</p><p class="stat-hint">уникальных зрителей</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Вовлечённость</span><p class="stat-value">{m.avgViewPercent}%</p><p class="stat-hint">средний просмотр</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Просмотры на зрителя</span><p class="stat-value">{m.uniqueViewers ? (m.views / m.uniqueViewers).toFixed(1) : '0'}</p><p class="stat-hint">в среднем</p></div>
			</div>
			<div class="mt-5 grid gap-5 lg:grid-cols-2">
				<section class="studio-card">
					<h2 class="font-display text-[17px] font-bold">Новые подписчики</h2>
					{#if recentSubscribers.length > 0}
						<div class="mt-6 flex flex-col gap-2">
							{#each recentSubscribers as sub (sub.id)}
								<div class="flex items-center gap-3 rounded-[13px] bg-(--bg-subtle) p-3">
									<Avatar name={sub.name} image={sub.image} id={sub.id} size={38} />
									<div class="min-w-0 flex-1"><p class="truncate text-[13px] font-semibold">{sub.name}</p><p class="text-[11px] text-(--text-tertiary)">{formatDateShort(sub.createdAt)}</p></div>
									<StudioIcon name="check_circle" size={16} class="text-(--text-tertiary)" />
								</div>
							{/each}
						</div>
					{:else}
						<p class="mt-6 text-[13px] text-(--text-tertiary)">Пока нет новых подписчиков</p>
					{/if}
				</section>
				<section class="studio-card">
					<h2 class="font-display text-[17px] font-bold">Портрет аудитории</h2>
					<div class="mt-6 flex flex-col gap-6">
						<div><div class="mb-2 flex justify-between text-[13px]"><span class="text-(--text-secondary)">Новые зрители</span><span class="font-bold tabular-nums">{m.uniqueViewers}</span></div><div class="h-2 rounded-full bg-(--bg-subtle)"><div class="bar h-full rounded-full bg-(--text-secondary)" style="width:100%"></div></div></div>
						<div><div class="mb-2 flex justify-between text-[13px]"><span class="text-(--text-secondary)">Вернулись досматривать</span><span class="font-bold tabular-nums">{m.completed}</span></div><div class="h-2 rounded-full bg-(--bg-subtle)"><div class="bar h-full rounded-full bg-(--text)" style="width:{m.sessions ? Math.min(100, Math.round(m.completed * 100 / m.sessions)) : 0}%"></div></div></div>
					</div>
				</section>
			</div>
		{:else if tab === 'comments'}
			<section class="studio-card">
				<div class="mb-5 flex items-start justify-between gap-3">
					<div><h2 class="font-display text-[17px] font-bold">Отзывы</h2><p class="mt-1 text-[12px] text-(--text-tertiary)">Комментарии и сообщения из чата трансляций</p></div>
					<span class="studio-icon-badge"><StudioIcon name="comment" size={18} /></span>
				</div>

				<div class="mb-5 inline-flex gap-1 rounded-[10px] bg-(--bg-subtle) p-1">
					<button
						type="button"
						class="rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition {feedbackTab === 'comments' ? 'bg-(--bg-active) text-(--text)' : 'text-(--text-tertiary) hover:text-(--text)'}"
						onclick={() => (feedbackTab = 'comments')}
					>
						Комментарии
						{#if analytics.recentComments.length}<span class="ml-1 text-(--text-tertiary)">{analytics.recentComments.length}</span>{/if}
					</button>
					<button
						type="button"
						class="rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition {feedbackTab === 'chat' ? 'bg-(--bg-active) text-(--text)' : 'text-(--text-tertiary) hover:text-(--text)'}"
						onclick={() => (feedbackTab = 'chat')}
					>
						Чат
						{#if analytics.recentStreamMessages.length}<span class="ml-1 text-(--text-tertiary)">{analytics.recentStreamMessages.length}</span>{/if}
					</button>
				</div>

				{#if feedbackTab === 'comments'}
					{#if analytics.recentComments.length > 0}
						<div class="flex flex-col gap-2">
							{#each analytics.recentComments as comment (comment.id)}
								<a href="/watch/{comment.videoId}" class="flex gap-3 rounded-[14px] p-3 transition hover:bg-(--bg-subtle)">
									<Avatar name={comment.author} image={comment.image} id={comment.author} size={38} />
									<div class="min-w-0">
										<p class="flex flex-wrap items-center gap-2 text-[13px]"><strong class="truncate">{comment.author}</strong><span class="text-[11px] text-(--text-tertiary)">{timeAgo(comment.createdAt)}</span></p>
										<p class="mt-1 text-[13px] leading-relaxed text-(--text-secondary)">{comment.content}</p>
										<p class="mt-1.5 truncate text-[11px] text-(--text-tertiary)">к видео «{comment.videoTitle}»</p>
									</div>
								</a>
							{/each}
						</div>
					{:else}
						<p class="text-[13px] text-(--text-tertiary)">Комментариев пока нет</p>
					{/if}
				{:else if analytics.recentStreamMessages.length > 0}
					<div class="flex flex-col gap-2">
						{#each analytics.recentStreamMessages as message (message.id)}
							<div class="flex gap-3 rounded-[14px] p-3 transition hover:bg-(--bg-subtle)">
								<Avatar name={message.author} image={message.image} id={message.author} size={38} />
								<div class="min-w-0">
									<p class="flex flex-wrap items-center gap-2 text-[13px]"><strong class="truncate">{message.author}</strong><span class="text-[11px] text-(--text-tertiary)">{timeAgo(message.createdAt)}</span></p>
									<p class="mt-1 text-[13px] leading-relaxed text-(--text-secondary)">{message.content}</p>
									<p class="mt-1.5 truncate text-[11px] text-(--text-tertiary)">в чате трансляции «{message.streamTitle || 'Без названия'}»</p>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-[13px] text-(--text-tertiary)">Сообщений в чате пока нет</p>
				{/if}
			</section>
		{:else if tab === 'subtitles'}
			<section class="studio-card">
				<div class="mb-5 flex items-start justify-between gap-3">
					<div><h2 class="font-display text-[17px] font-bold">Субтитры</h2><p class="mt-1 text-[12px] text-(--text-tertiary)">Добавляйте субтитры при редактировании видео</p></div>
					<span class="studio-icon-badge"><StudioIcon name="subtitles" size={18} /></span>
				</div>
				{#if m.videos.length > 0}
					<div class="flex flex-col gap-2">
						{#each m.videos.slice(0, 5) as video (video.id)}
							<div class="flex items-center gap-3 rounded-[14px] bg-(--bg-subtle) p-3">
								<span class="flex h-10 w-16 shrink-0 items-center justify-center rounded-[8px] bg-(--bg-active)"><StudioIcon name="movie" size={18} class="text-(--text-secondary)" /></span>
								<span class="min-w-0 flex-1 truncate text-[13px] font-medium">{video.title}</span>
								<a href="/edit/{video.id}" class="studio-small-btn">Добавить</a>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-[13px] text-(--text-tertiary)">Загрузите видео, чтобы добавить субтитры</p>
				{/if}
			</section>
		{:else if tab === 'copyright'}
			<div class="grid gap-5 lg:grid-cols-2">
				<section class="studio-card">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[17px] font-bold">Нарушения</h2>
						<span class="studio-icon-badge"><StudioIcon name="check_circle" size={18} /></span>
					</div>
					<p class="text-[13px] leading-relaxed text-(--text-secondary)">Действительные предупреждения о нарушениях сообщества</p>
					<span class="mt-5 inline-flex items-center gap-1.5 rounded-[9px] bg-(--bg-subtle) px-3 py-1.5 text-[11px] font-semibold text-(--text-secondary)"><StudioIcon name="check" size={14} />Нарушений нет</span>
				</section>
				<section class="studio-card">
					<div class="mb-4 flex items-center justify-between">
						<h2 class="font-display text-[17px] font-bold">Авторские права</h2>
						<span class="studio-icon-badge"><StudioIcon name="copyright" size={18} /></span>
					</div>
					<p class="text-[13px] leading-relaxed text-(--text-secondary)">Заявки на удаление контента и споры об авторских правах будут отображаться здесь.</p>
					<a href="/help" class="btn-secondary mt-5 h-9 px-4 text-[12px]">Центр авторских прав</a>
				</section>
			</div>
		{:else if tab === 'monetization'}
			<div class="stats-grid">
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Просмотры</span><p class="stat-value">{formatCompact(totals.views)}</p><p class="stat-hint">всего на канале</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Время просмотра</span><p class="stat-value">{formatDuration(totals.watchSeconds)}</p><p class="stat-hint">суммарно</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Подписчики</span><p class="stat-value">{formatCompact(totals.subscribers)}</p><p class="stat-hint">текущая аудитория</p></div>
				<div class="stat-card"><span class="text-[13px] text-(--text-secondary)">Лайки</span><p class="stat-value">{formatCompact(totals.likes)}</p><p class="stat-hint">на видео</p></div>
			</div>
			<section class="studio-card mt-5">
				<div class="flex items-start gap-4">
					<span class="studio-icon-badge !h-11 !w-11"><StudioIcon name="monetization_on" size={22} /></span>
					<div>
						<h2 class="font-display text-[17px] font-bold">Монетизация пока недоступна</h2>
						<p class="mt-2 max-w-2xl text-[13px] leading-relaxed text-(--text-secondary)">Подключите монетизацию, чтобы получать доход от просмотров, Shorts и трансляций. Условия программы появятся здесь.</p>
						<a href="/help" class="btn-secondary mt-5 h-9 px-4 text-[12px]">Узнать об условиях</a>
					</div>
				</div>
			</section>
		{:else if tab === 'customization'}
			<section class="studio-card max-w-3xl">
				<div class="flex items-start gap-4">
					<span class="studio-icon-badge !h-11 !w-11"><StudioIcon name="palette" size={22} /></span>
					<div>
						<h2 class="font-display text-[17px] font-bold">Настройка канала</h2>
						<p class="mt-2 max-w-2xl text-[13px] leading-relaxed text-(--text-secondary)">Измените аватар, баннер, описание и оформление канала. Все изменения сразу появятся на странице канала.</p>
						<a href="/settings" class="btn-secondary mt-5 h-9 px-4 text-[12px]">Открыть настройки</a>
					</div>
				</div>
			</section>
		{:else if tab === 'audio'}
			<section class="studio-card">
				<div class="flex flex-col items-center justify-center py-16 text-center">
					<span class="studio-icon-badge !h-14 !w-14"><StudioIcon name="library_music" size={28} /></span>
					<h2 class="font-display mt-5 text-[18px] font-bold">Аудиотека пуста</h2>
					<p class="mt-2 max-w-md text-[13px] leading-relaxed text-(--text-secondary)">Здесь появятся музыка и звуковые эффекты, которые можно добавить в видео.</p>
				</div>
			</section>
		{:else if tab === 'feedback'}
			<section class="studio-card max-w-2xl">
				<div class="flex items-start gap-4">
					<span class="studio-icon-badge !h-11 !w-11"><StudioIcon name="feedback" size={22} /></span>
					<div class="min-w-0 flex-1">
						<h2 class="font-display text-[17px] font-bold">Отправить отзыв</h2>
						<p class="mt-2 text-[13px] leading-relaxed text-(--text-secondary)">Расскажите, что можно улучшить в Студии. Мы читаем каждый отзыв.</p>
						<textarea bind:value={feedbackText} class="field mt-5 min-h-[120px] w-full resize-y p-3 text-[13px]" placeholder="Ваш отзыв..."></textarea>
						<button class="btn-primary mt-3 h-9 px-4 text-[12px]" onclick={sendFeedback} disabled={!feedbackText.trim() || sendingFeedback}>
							{sendingFeedback ? 'Отправляем...' : 'Отправить'}
						</button>
					</div>
				</div>
			</section>
				{/if}
			</div>
		{/key}
	</div>
</StudioShell>

<style>
	.studio-page {
		max-width: 1600px;
		margin: 0 auto;
	}

	.studio-page-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 20px;
	}

	.studio-eyebrow {
		margin-bottom: 4px;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--text-tertiary);
	}

	.studio-title {
		font-family: 'Unbounded', var(--font-sans);
		font-size: clamp(20px, 2.6vw, 28px);
		line-height: 1.2;
		font-weight: 700;
		letter-spacing: -0.045em;
	}

	.studio-subtitle {
		margin-top: 5px;
		font-size: 13px;
		color: var(--text-secondary);
	}

	.studio-page-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.studio-range {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		border: 1px solid var(--border-strong);
		border-radius: 12px;
		background: var(--bg-elevated);
		padding: 3px;
	}

	.studio-range-btn {
		border-radius: 9px;
		padding: 6px 12px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-tertiary);
		white-space: nowrap;
		transition:
			background-color 0.18s ease,
			color 0.18s ease,
			transform 0.18s ease,
			box-shadow 0.18s ease;
	}

	.studio-range-btn:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.studio-range-btn:active {
		transform: scale(0.96);
	}

	.studio-range-btn.active {
		background: var(--text);
		color: var(--text-inverse);
		box-shadow: 0 2px 10px -4px rgb(0 0 0 / 0.55);
	}

	.studio-range-btn:focus-visible,
	.studio-round-btn:focus-visible {
		outline: 2px solid var(--text-secondary);
		outline-offset: 2px;
	}

	.studio-round-btn {
		display: inline-flex;
		height: 38px;
		width: 38px;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--bg-elevated);
		color: var(--text-secondary);
		transition:
			background-color 0.18s ease,
			border-color 0.18s ease,
			color 0.18s ease,
			transform 0.18s ease,
			box-shadow 0.18s ease;
	}

	.studio-round-btn:hover {
		border-color: var(--text-tertiary);
		background: var(--bg-hover);
		color: var(--text);
		transform: translateY(-1px);
		box-shadow: 0 6px 16px -10px rgb(0 0 0 / 0.8);
	}

	.studio-round-btn:active {
		transform: scale(0.94);
	}

	.studio-tabs-scroll {
		margin-bottom: 20px;
		overflow-x: auto;
		padding: 1px 0;
	}

	.studio-tabs {
		display: inline-flex;
		gap: 4px;
		border: 1px solid var(--border-strong);
		border-radius: 14px;
		background: var(--bg-elevated);
		padding: 4px;
	}

	.studio-tab {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		border: 0;
		border-radius: 10px;
		padding: 8px 14px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text-secondary);
		white-space: nowrap;
		transition:
			background-color 0.18s ease,
			color 0.18s ease,
			transform 0.18s ease,
			box-shadow 0.18s ease;
	}

	.studio-tab:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.studio-tab:active {
		transform: scale(0.97);
	}

	.studio-tab.active {
		background: var(--text);
		color: var(--text-inverse);
		box-shadow: 0 2px 10px -4px rgb(0 0 0 / 0.55);
	}

	.studio-tab.active:hover {
		background: var(--text);
		color: var(--text-inverse);
	}

	.studio-tab:focus-visible {
		outline: 2px solid var(--text-secondary);
		outline-offset: 2px;
	}

	.studio-tab-panel {
		animation: studio-panel-in 0.36s cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	@keyframes studio-panel-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.trend {
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		padding: 2px 8px;
		font-size: 11px;
		font-weight: 700;
		line-height: 1.5;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.trend.is-up {
		color: #24a35c;
		background: rgba(36, 163, 92, 0.12);
	}

	.trend.is-down {
		color: #e05252;
		background: rgba(224, 82, 82, 0.12);
	}

	.trend.is-flat {
		color: var(--text-tertiary);
		background: var(--bg-subtle);
	}

	.studio-icon-badge {
		display: inline-flex;
		height: 38px;
		width: 38px;
		flex: 0 0 38px;
		align-items: center;
		justify-content: center;
		border-radius: 12px;
		background: var(--bg-subtle);
		color: var(--text-secondary);
	}

	.studio-small-btn {
		display: inline-flex;
		height: 30px;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		border-radius: 9px;
		border: 1px solid var(--border-strong);
		padding: 0 12px;
		font-size: 11px;
		font-weight: 700;
		color: var(--text);
		transition: background-color 0.16s ease;
	}

	.studio-small-btn:hover {
		background: var(--bg-hover);
	}

	.stats-grid {
		display: grid;
		gap: 16px;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.stat-card,
	.studio-card {
		background: var(--bg-elevated);
		border-radius: 22px;
		padding: 20px;
		transition: background-color 0.2s ease, transform 0.2s ease;
	}

	.stat-card:hover {
		background: var(--bg-subtle);
		transform: translateY(-2px);
	}

	.stat-value {
		font-family: var(--font-display);
		margin-top: 16px;
		font-size: 30px;
		line-height: 1;
		font-weight: 800;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}

	.stat-hint {
		margin-top: 8px;
		font-size: 12px;
		color: var(--text-tertiary);
	}

	.dashboard-grid {
		display: grid;
		gap: 18px;
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}

	.chart-wrap {
		position: relative;
		padding-top: 16px;
	}

	.chart-svg {
		display: block;
		width: 100%;
		height: 210px;
		overflow: visible;
	}

	.chart-y-labels {
		position: absolute;
		top: 43px;
		left: 0;
		display: flex;
		height: 165px;
		width: 5%;
		flex-direction: column;
		justify-content: space-between;
		align-items: flex-start;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		color: var(--text-tertiary);
	}

	.chart-bar {
		transition: opacity 0.2s ease;
	}

	.chart-tip {
		position: absolute;
		top: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 2px;
		transform: translateX(-50%);
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		background: var(--bg-elevated);
		padding: 6px 10px;
		box-shadow: 0 8px 24px -12px rgb(0 0 0 / 0.5);
		pointer-events: none;
		white-space: nowrap;
	}

	.chart-tip span {
		font-size: 10px;
		font-weight: 600;
		color: var(--text-tertiary);
	}

	.chart-tip strong {
		font-size: 13px;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}

	.chart-axis {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		margin-top: 8px;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		color: var(--text-tertiary);
		padding-left: 7%;
	}

	.bar {
		transition: width 0.8s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.mini-box {
		background: var(--bg-subtle);
		border-radius: 14px;
		padding: 16px;
	}

	.mini-box span {
		display: block;
		font-size: 12px;
		color: var(--text-tertiary);
	}

	.mini-box strong {
		display: block;
		margin-top: 6px;
		font-family: var(--font-display);
		font-size: 20px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.action-btn {
		display: inline-flex;
		height: 32px;
		width: 32px;
		align-items: center;
		justify-content: center;
		border-radius: 9px;
		color: var(--text-secondary);
		transition: background-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
	}

	.action-btn:hover {
		background: var(--bg-hover);
		color: var(--text);
		transform: translateY(-1px);
	}

	.action-btn:disabled {
		opacity: 0.4;
		pointer-events: none;
	}

	@media (min-width: 640px) {
		.stats-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		.dashboard-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1024px) {
		.dashboard-grid {
			grid-template-columns: 1fr 1.25fr 1fr;
		}

		.card-channel {
			grid-row: span 2;
		}

		.stat-card,
		.studio-card {
			padding: 24px;
			border-radius: 26px;
		}
	}

	@media (min-width: 1536px) {
		.dashboard-grid {
			grid-template-columns: 1fr 1.2fr 1fr 1fr;
		}

		.card-channel {
			grid-row: span 2;
		}
	}

	@media (max-width: 639px) {
		.studio-title {
			font-size: 20px;
		}

		.studio-page-head {
			align-items: flex-start;
		}

		.studio-page-actions {
			width: 100%;
		}

		.studio-range {
			flex: 1;
			justify-content: space-between;
		}

		.studio-range-btn {
			flex: 1;
			padding-inline: 6px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.studio-tab-panel {
			animation: none;
		}

		.chart-bar {
			transition: none;
		}

		.bar {
			transition: none;
		}
	}
</style>
