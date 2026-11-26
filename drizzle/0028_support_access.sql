CREATE TABLE support_access_grants(
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
 moment_version INTEGER NOT NULL, ticket_id TEXT NOT NULL REFERENCES service_tickets(id) ON DELETE CASCADE, staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
 fields TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER DEFAULT 1 NOT NULL
);
CREATE INDEX support_by_owner ON support_access_grants(customer_id,created_at);
CREATE INDEX support_by_staff ON support_access_grants(staff_id,expires_at);
CREATE TRIGGER support_revoke_on_moment AFTER UPDATE OF version,deleted_at ON moments
WHEN NEW.version<>OLD.version OR NEW.deleted_at IS NOT NULL BEGIN
 UPDATE support_access_grants SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE moment_id=NEW.id AND revoked_at IS NULL;
END;
CREATE TRIGGER support_revoke_on_ticket AFTER UPDATE OF status,owner_id ON service_tickets
WHEN NEW.owner_id IS NOT OLD.owner_id OR NEW.status IN ('resolved','closed') BEGIN
 UPDATE support_access_grants SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE ticket_id=NEW.id AND revoked_at IS NULL;
END;
CREATE TRIGGER support_revoke_on_staff AFTER UPDATE OF active,roles,customer_id ON staff
WHEN NEW.active<>1 OR NEW.customer_id<>OLD.customer_id OR NEW.roles<>OLD.roles BEGIN
 UPDATE support_access_grants SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),version=version+1 WHERE staff_id=NEW.id AND revoked_at IS NULL;
END;

