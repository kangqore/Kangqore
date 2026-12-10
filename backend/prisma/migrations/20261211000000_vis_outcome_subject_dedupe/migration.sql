-- Kangqore VIS outcomes: what a value measures, and a key that lets a re-sync
-- of the same rolling window (Search Console) update rows instead of adding them.
-- Hand-written from `prisma migrate diff`, keeping only these statements: the
-- diff also proposed dropping ontology_objects_props_gin_idx (raw-SQL index the
-- schema cannot express) and renaming vertical_editions.aegisProfile, which is
-- separate pre-existing drift (see docs/DEFERRED.md).

-- AlterTable
ALTER TABLE "kangqore_vis_outcomes" ADD COLUMN     "dedupeKey" TEXT,
ADD COLUMN     "subject" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "kangqore_vis_outcomes_dedupeKey_key" ON "kangqore_vis_outcomes"("dedupeKey");

-- CreateIndex
CREATE INDEX "kangqore_vis_outcomes_subject_metric_measuredAt_idx" ON "kangqore_vis_outcomes"("subject", "metric", "measuredAt");
