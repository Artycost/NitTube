export type MiniVideo = {
	id: string;
	src: string;
	poster: string | null;
	title: string;
	time: number;
	muted: boolean;
};

class MiniPlayerStore {
	video = $state<MiniVideo | null>(null);

	open(video: MiniVideo) {
		this.video = video;
	}

	close() {
		this.video = null;
	}
}

export const miniPlayer = new MiniPlayerStore();
