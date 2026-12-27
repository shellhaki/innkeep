-- Version of the post-quantum key around the ciphertext. Null means not wrapped yet.
ALTER TABLE boxd_connections ADD COLUMN outer_version integer CHECK (outer_version > 0);
