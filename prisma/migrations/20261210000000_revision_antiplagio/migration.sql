-- Antiplagio: attempts over the threshold are reviewed by the instructor instead of annulled.
ALTER TABLE "Resultado"
  ADD COLUMN "paraRevision" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "revision" TEXT,
  ADD COLUMN "revisadaEn" TIMESTAMP(3),
  ADD COLUMN "antesDeAnular" JSONB,
  ADD COLUMN "eventosAntiplagio" JSONB;
