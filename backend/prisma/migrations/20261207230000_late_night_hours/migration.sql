-- Data-only migration for existing development databases: give two seeded
-- restaurants late-night hours (one 24h, one crossing midnight) so ordering can be
-- tested at any time of day. Does nothing if those restaurants don't exist.
UPDATE "opening_hours" SET "opens_at" = '00:00', "closes_at" = '00:00', "is_closed" = false
WHERE "restaurant_id" IN (SELECT "id" FROM "restaurants" WHERE "slug" = 'wrap-district');
UPDATE "restaurants" SET "cuisine_tags" = array_append("cuisine_tags", '24 hours')
WHERE "slug" = 'wrap-district' AND NOT ('24 hours' = ANY("cuisine_tags"));
UPDATE "opening_hours" SET "opens_at" = '12:00', "closes_at" = '03:00', "is_closed" = false
WHERE "restaurant_id" IN (SELECT "id" FROM "restaurants" WHERE "slug" = 'the-suya-lab');
