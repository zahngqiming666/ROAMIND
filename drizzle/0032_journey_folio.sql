CREATE TABLE journey_folio_leaves (
 id TEXT PRIMARY KEY, journey_id TEXT NOT NULL REFERENCES journeys(id),
 owner_id TEXT NOT NULL REFERENCES customers(id), moment_id TEXT NOT NULL REFERENCES moments(id),
 title TEXT, note TEXT, layout TEXT NOT NULL DEFAULT 'ruled', sticker TEXT NOT NULL DEFAULT '', show_media INTEGER NOT NULL DEFAULT 1,
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX folio_by_moment ON journey_folio_leaves(journey_id,owner_id,moment_id);
CREATE TABLE journey_folio_grants (
 id TEXT PRIMARY KEY, journey_id TEXT NOT NULL REFERENCES journeys(id),
 owner_id TEXT NOT NULL REFERENCES customers(id), editor_id TEXT NOT NULL REFERENCES customers(id),
 member_version INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1,
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX folio_by_editor ON journey_folio_grants(journey_id,owner_id,editor_id);

CREATE TABLE moment_annotations (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), moment_id TEXT NOT NULL REFERENCES moments(id),
 kind TEXT NOT NULL CHECK(kind IN ('remark','annotation')), text TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX moment_annotation_reader ON moment_annotations(customer_id,moment_id,created_at,id);
CREATE UNIQUE INDEX one_current_remark ON moment_annotations(customer_id,moment_id) WHERE kind='remark';
