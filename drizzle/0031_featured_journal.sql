CREATE TABLE featured_journal (
 id TEXT PRIMARY KEY CHECK(id='featured'),
 draft TEXT,
 published_revision INTEGER,
 demo_revoked INTEGER NOT NULL DEFAULT 0 CHECK(demo_revoked IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE featured_journal_revisions (
 revision INTEGER PRIMARY KEY,
 document TEXT NOT NULL,
 published_at TEXT NOT NULL
);
