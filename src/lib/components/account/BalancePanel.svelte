<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import type { HubMonetization } from './types';

	let {
		monetization,
		onOpenHelp
	}: { monetization: HubMonetization | null; onOpenHelp: () => void } = $props();

	const connected = $derived(Boolean(monetization?.connected));
	const currency = $derived(monetization?.currency ?? '₽');
	const balance = $derived(monetization?.balance ?? 0);
	const available = $derived(monetization?.available ?? 0);
	const formatMoney = (value: number) => `${value.toLocaleString('ru-RU')} ${currency}`;
</script>

<div class="space-y-4 p-4 pb-8">
	<section class="balance-hero">
		<div class="flex items-start justify-between gap-3">
			<div>
				<p class="text-[10.5px] font-bold tracking-[0.14em] uppercase opacity-60">Текущий баланс</p>
				<p class="font-display mt-2 text-[36px] leading-none font-extrabold tracking-[-0.05em]">
					{formatMoney(balance)}
				</p>
			</div>
			<span class="balance-hero-icon"><Icon name="wallet" size={22} /></span>
		</div>

		<div class="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
			<div>
				<p class="text-[10.5px] font-semibold tracking-[0.06em] uppercase opacity-55">Доступно к выводу</p>
				<p class="mt-1 text-[17px] font-extrabold">{formatMoney(available)}</p>
			</div>
			<button type="button" class="withdraw-btn" disabled title="Минимум для вывода — 1 000 ₽">
				Вывести
			</button>
		</div>
	</section>

	<section class="card">
		<div class="flex items-start gap-3">
			<span class="card-icon card-icon-red"><Icon name="chart" size={19} /></span>
			<div class="min-w-0 flex-1">
				<h3 class="text-[14px] font-bold">Баланс с монетизации</h3>
				<p class="mt-1 text-[12px] leading-relaxed text-(--text-secondary)">
					{monetization?.reason ?? 'Монетизация не подключена'}
				</p>
			</div>
			<span class="status-pill" class:status-pill-off={!connected}>
				{connected ? 'Активна' : 'Недоступно'}
			</span>
		</div>

		<div class="mt-4 space-y-2.5">
			<div>
				<div class="mb-1.5 flex items-center justify-between text-[11px]">
					<span class="font-semibold text-(--text-secondary)">4 000 часов просмотра</span>
					<span class="font-bold text-(--text-tertiary)">0%</span>
				</div>
				<div class="progress"><span style="width: 0%"></span></div>
			</div>
			<div>
				<div class="mb-1.5 flex items-center justify-between text-[11px]">
					<span class="font-semibold text-(--text-secondary)">1 000 подписчиков</span>
					<span class="font-bold text-(--text-tertiary)">0%</span>
				</div>
				<div class="progress"><span style="width: 0%"></span></div>
			</div>
		</div>

		<div class="mt-4 rounded-[14px] bg-(--bg-subtle) p-3">
			<p class="text-[11px] leading-relaxed text-(--text-tertiary)">
				Монетизация станет доступна после выполнения условий программы партнёров и проверки правил
				сообщества. Доходы появятся здесь автоматически.
			</p>
		</div>

		<button type="button" class="btn-secondary mt-4 h-10 w-full text-[12.5px]" onclick={onOpenHelp}>
			<Icon name="help" size={16} />
			Как подключить монетизацию
		</button>
	</section>

	<section class="card">
		<div class="flex items-center gap-2">
			<Icon name="history" size={17} />
			<h3 class="text-[14px] font-bold">История операций</h3>
		</div>
		<div class="mt-5 flex flex-col items-center rounded-[14px] bg-(--bg-subtle) px-4 py-8 text-center">
			<span class="flex h-11 w-11 items-center justify-center rounded-[14px] bg-(--bg-elevated)">
				<Icon name="wallet" size={20} />
			</span>
			<p class="mt-3 text-[12.5px] font-semibold">Операций пока нет</p>
			<p class="mt-1 max-w-[230px] text-[11px] leading-relaxed text-(--text-tertiary)">
				Здесь появятся начисления, выводы и списания после подключения монетизации.
			</p>
		</div>
	</section>

	<p class="px-2 text-center text-[10.5px] leading-relaxed text-(--text-tertiary)">
		Выплаты обрабатываются в течение 3–5 рабочих дней. Минимальная сумма вывода — 1 000 ₽.
	</p>
</div>

<style>
	.balance-hero {
		border-radius: 22px;
		background:
			radial-gradient(120% 120% at 15% 0%, rgb(255 255 255 / 0.16), transparent 52%),
			linear-gradient(145deg, #2b2b2f, #121214 70%);
		padding: 18px;
		color: #fff;
		box-shadow: 0 18px 40px -24px rgb(0 0 0 / 0.8);
	}

	:global(:root.light) .balance-hero {
		background:
			radial-gradient(120% 120% at 15% 0%, rgb(255 255 255 / 0.22), transparent 55%),
			linear-gradient(145deg, #34343a, #18181b 75%);
	}

	.balance-hero-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: 14px;
		background: rgb(255 255 255 / 0.12);
	}

	.withdraw-btn {
		border-radius: 11px;
		background: #fff;
		padding: 9px 18px;
		font-size: 12.5px;
		font-weight: 800;
		color: #111;
		transition: transform 0.16s ease, opacity 0.16s ease;
	}

	.withdraw-btn:disabled {
		opacity: 0.4;
	}

	.withdraw-btn:not(:disabled):active {
		transform: scale(0.96);
	}

	.card {
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--bg-elevated);
		padding: 15px;
	}

	.card-icon {
		display: grid;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 13px;
		background: var(--bg-subtle);
	}

	.card-icon-red {
		background: rgb(239 68 68 / 0.12);
		color: #ef4444;
	}

	.status-pill {
		flex-shrink: 0;
		border-radius: 999px;
		background: rgb(16 185 129 / 0.14);
		padding: 5px 9px;
		font-size: 9.5px;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #10b981;
	}

	.status-pill-off {
		background: rgb(239 68 68 / 0.12);
		color: #ef4444;
	}

	.progress {
		height: 6px;
		overflow: hidden;
		border-radius: 999px;
		background: var(--bg-active);
	}

	.progress span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, #ef4444, #f97316);
	}
</style>
