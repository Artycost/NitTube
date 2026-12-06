CREATE TABLE view_sessions (
	id TEXT PRIMARY KEY NOT NULL,
	video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
	viewer_key TEXT NOT NULL,
	viewer_id TEXT REFERENCES user(id) ON DELETE SET NULL,
	source TEXT NOT NULL DEFAULT 'watch',
	watched_seconds INTEGER NOT NULL DEFAULT 0,
	last_ping_at INTEGER NOT NULL,
	view_event_id TEXT,
	created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX view_sessions_video_idx ON view_sessions(video_id);
CREATE INDEX view_sessions_created_idx ON view_sessions(created_at);
