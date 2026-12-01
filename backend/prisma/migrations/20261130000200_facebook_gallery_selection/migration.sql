-- NULL preserves the live gallery semantics of requests created before selection existed.
ALTER TABLE "FacebookPublication" ADD COLUMN "galleryPaths" JSONB
  CHECK ("galleryPaths" IS NULL OR (kind = 'gallery' AND
    CASE WHEN jsonb_typeof("galleryPaths") = 'array'
      THEN jsonb_array_length("galleryPaths") BETWEEN 1 AND 20 ELSE false END));
