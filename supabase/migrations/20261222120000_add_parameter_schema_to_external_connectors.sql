-- ACC-D2 / ACC-D3: an external connector may declare a parameter schema, proposed and approved in
-- the same change as its endpoint. Nullable: a registration with no schema is not checked, as today.
ALTER TABLE external_connector_changes
  ADD COLUMN IF NOT EXISTS parameter_schema JSONB;

ALTER TABLE external_connectors
  ADD COLUMN IF NOT EXISTS parameter_schema JSONB;
