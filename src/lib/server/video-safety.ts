import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { env, pipeline } from '@huggingface/transformers';
import { publicToPath } from './files';

const MODEL = 'onnx-community/nsfw_image_detection-ONNX';
const MAX_FRAMES = 300;
const FRAME_BATCH_SIZE = 12;
const EXPLICIT_THRESHOLD = 0.88;

type LabelScore = { label: string; score: number };
type ImageClassifier = (
	images: string[],
	options: { top_k: null }
) => Promise<LabelScore[][]>;

let classifierPromise: Promise<ImageClassifier> | null = null;

export class VideoSafetyError extends Error {
	constructor(
		readonly status: 400 | 503,
		message: string
	) {
		super(message);
	}
}

function getClassifier(): Promise<ImageClassifier> {
	if (!classifierPromise) {
		env.cacheDir = path.resolve('data/models');
		env.allowRemoteModels = true;
		env.allowLocalModels = false;
		classifierPromise = pipeline('image-classification', MODEL, {
			dtype: 'q8'
		}) as unknown as Promise<ImageClassifier>;
	}
	return classifierPromise;
}

function extractFrames(source: string, directory: string, interval: number): Promise<void> {
	return new Promise((resolve, reject) => {
		if (!ffmpegPath) {
			reject(new VideoSafetyError(503, 'Проверка видео временно недоступна.'));
			return;
		}

		const output = path.join(directory, 'frame-%04d.jpg');
		const filter = `fps=1/${interval},scale=224:224:force_original_aspect_ratio=decrease,pad=224:224`;
		const child = spawn(
			ffmpegPath,
			[
				'-hide_banner', '-loglevel', 'error', '-nostdin', '-i', source,
				'-vf', filter, '-frames:v', String(MAX_FRAMES), '-q:v', '4', output
			],
			{ stdio: ['ignore', 'ignore', 'pipe'] }
		);
		let stderr = '';
		child.stderr?.on('data', (chunk: Buffer) => {
			stderr = (stderr + chunk.toString()).slice(-8192);
		});
		child.once('error', reject);
		child.once('close', (code) => {
			if (code === 0) resolve();
			else {
				console.error('Video frame extraction failed', { code, stderr });
				reject(new VideoSafetyError(400, 'Не удалось прочитать видео. Проверьте файл и повторите загрузку.'));
			}
		});
	});
}

export async function inspectVideoForExplicitContent(videoUrl: string, durationSeconds: number) {
	const source = publicToPath(videoUrl);
	if (!source) throw new VideoSafetyError(503, 'Не удалось открыть видео для проверки.');
	if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
		throw new VideoSafetyError(400, 'Не удалось определить длительность видео для проверки.');
	}

	const directory = await mkdtemp(path.join(os.tmpdir(), 'nittube-safety-'));
	try {
		const interval = Math.max(2, Math.ceil(durationSeconds / MAX_FRAMES));
		await extractFrames(source, directory, interval);
		const frames = (await readdir(directory))
			.filter((name) => /^frame-\d+\.jpg$/i.test(name))
			.sort()
			.map((name) => path.join(directory, name));

		if (!frames.length) throw new VideoSafetyError(400, 'В видео не удалось найти кадры для проверки.');

		const classifier = await getClassifier();
		for (let offset = 0; offset < frames.length; offset += FRAME_BATCH_SIZE) {
			const batch = frames.slice(offset, offset + FRAME_BATCH_SIZE);
			const results = await classifier(batch, { top_k: null });
			for (const labels of results) {
				const explicitScore = Math.max(
					0,
					...labels
						.filter((item) => ['porn', 'hentai'].includes(item.label.toLowerCase()))
						.map((item) => item.score)
				);
				if (explicitScore >= EXPLICIT_THRESHOLD) {
					throw new VideoSafetyError(400, 'Видео не прошло автоматическую проверку на откровенный контент.');
				}
			}
		}
	} catch (cause) {
		if (cause instanceof VideoSafetyError) throw cause;
		console.error('video safety check failed', cause);
		throw new VideoSafetyError(503, 'Проверка видео временно недоступна. Повторите загрузку позже.');
	} finally {
		await rm(directory, { recursive: true, force: true }).catch(() => {});
	}
}
