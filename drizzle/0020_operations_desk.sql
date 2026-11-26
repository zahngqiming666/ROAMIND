CREATE TABLE operations_projects (
 id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL UNIQUE REFERENCES suppliers(id),
 draft TEXT NOT NULL, published TEXT, status TEXT NOT NULL CHECK(status IN ('draft','review','published','returned')),
 review_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE departure_allocations (
 id TEXT PRIMARY KEY, departure_id TEXT NOT NULL UNIQUE REFERENCES tour_departures(id),
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 0 AND 100000), evidence TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
);
CREATE VIEW departure_occupants AS
 SELECT b.id AS booking_id,b.departure_id,b.people FROM tour_bookings b
 LEFT JOIN tour_orders o ON o.booking_id=b.id
 WHERE (o.id IS NOT NULL AND o.status<>'cancelled') OR
 (o.id IS NULL AND b.status='agency_confirmed' AND b.confirmation_expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now'));
CREATE VIEW operations_availability AS
 SELECT a.departure_id,a.capacity, a.capacity-coalesce(sum(v.people),0) AS available_seats
 FROM departure_allocations a LEFT JOIN departure_occupants v ON a.departure_id=v.departure_id GROUP BY a.departure_id;

