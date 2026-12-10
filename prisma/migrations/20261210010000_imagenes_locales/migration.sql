-- Local image storage (UPLOAD_DIR) with a per-instructor quota.
ALTER TABLE "Instructor"
  ADD COLUMN "cuotaImagenesMB" INTEGER,
  ADD COLUMN "destinoImagenes" TEXT;

CREATE TABLE "ImagenSubida" (
    "id" TEXT NOT NULL,
    "instructorId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImagenSubida_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ImagenSubida_nombre_key" ON "ImagenSubida"("nombre");
CREATE INDEX "ImagenSubida_instructorId_idx" ON "ImagenSubida"("instructorId");
