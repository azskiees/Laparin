-- Tantangan Azure K04: foto menu disimpan di Azure Blob Storage (container menu-images).
-- Database hanya menyimpan URL blob-nya.
ALTER TABLE menus ADD COLUMN image_url VARCHAR(500) NULL;
