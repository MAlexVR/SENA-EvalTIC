-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Instructor" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "resendApiKey" TEXT,
    "emailNotificaciones" BOOLEAN NOT NULL DEFAULT false,
    "cloudinaryCloudName" TEXT,
    "cloudinaryApiKey" TEXT,
    "cloudinaryApiSecret" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Instructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evaluacion" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "competencia" TEXT NOT NULL,
    "codigoCompetencia" TEXT NOT NULL,
    "resultadoAprendizaje" TEXT NOT NULL,
    "codigoRA" TEXT NOT NULL,
    "resultadosAprendizaje" JSONB NOT NULL DEFAULT '[]',
    "preguntas" JSONB NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT false,
    "fechaInicio" TIMESTAMP(3),
    "fechaFin" TIMESTAMP(3),
    "config" JSONB NOT NULL,
    "maxIntentos" INTEGER NOT NULL DEFAULT 1,
    "instructorId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ficha" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "programa" TEXT NOT NULL,
    "descripcion" TEXT,
    "instructorId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Ficha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asignacion" (
    "id" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "fechaInicio" TIMESTAMP(3),
    "fechaFin" TIMESTAMP(3),
    "fichaId" TEXT NOT NULL,
    "evaluacionId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asignacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntentoExtra" (
    "id" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 0,
    "aprendizId" TEXT NOT NULL,
    "evaluacionId" TEXT NOT NULL,

    CONSTRAINT "IntentoExtra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Aprendiz" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "tipoDocumento" TEXT NOT NULL DEFAULT 'CC',
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "email" TEXT,
    "emailInstitucional" TEXT,
    "emailPersonal" TEXT,
    "fichaId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aprendiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppConfig" (
    "clave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,

    CONSTRAINT "AppConfig_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "Resultado" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "tipoDocumento" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "puntaje" DOUBLE PRECISION NOT NULL,
    "aprobado" BOOLEAN NOT NULL,
    "preguntasCorrectas" INTEGER NOT NULL,
    "totalPreguntas" INTEGER NOT NULL,
    "tiempoUsado" INTEGER NOT NULL,
    "respuestas" JSONB NOT NULL,
    "resultadosRA" JSONB,
    "intento" INTEGER NOT NULL DEFAULT 1,
    "esPrueba" BOOLEAN NOT NULL DEFAULT false,
    "incidenciasAntiplagio" INTEGER NOT NULL DEFAULT 0,
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "evaluacionId" TEXT NOT NULL,
    "fichaId" TEXT NOT NULL,
    "presentadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Resultado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SesionEvaluacion" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "evaluacionId" TEXT NOT NULL,
    "fichaId" TEXT NOT NULL,
    "iniciadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiradoEn" TIMESTAMP(3) NOT NULL,
    "preguntasPresentadas" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "SesionEvaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidenciaAntiplagio" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "evaluacionId" TEXT NOT NULL,
    "fichaId" TEXT NOT NULL,
    "evento" TEXT NOT NULL,
    "registradoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncidenciaAntiplagio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instructor_email_key" ON "Instructor"("email");

-- CreateIndex
CREATE INDEX "Ficha_numero_idx" ON "Ficha"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Ficha_instructorId_numero_key" ON "Ficha"("instructorId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "Asignacion_fichaId_evaluacionId_key" ON "Asignacion"("fichaId", "evaluacionId");

-- CreateIndex
CREATE UNIQUE INDEX "IntentoExtra_aprendizId_evaluacionId_key" ON "IntentoExtra"("aprendizId", "evaluacionId");

-- CreateIndex
CREATE UNIQUE INDEX "Aprendiz_cedula_fichaId_key" ON "Aprendiz"("cedula", "fichaId");

-- CreateIndex
CREATE UNIQUE INDEX "Resultado_cedula_evaluacionId_intento_key" ON "Resultado"("cedula", "evaluacionId", "intento");

-- CreateIndex
CREATE UNIQUE INDEX "SesionEvaluacion_cedula_evaluacionId_fichaId_key" ON "SesionEvaluacion"("cedula", "evaluacionId", "fichaId");

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ficha" ADD CONSTRAINT "Ficha_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "Ficha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "Evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntentoExtra" ADD CONSTRAINT "IntentoExtra_aprendizId_fkey" FOREIGN KEY ("aprendizId") REFERENCES "Aprendiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntentoExtra" ADD CONSTRAINT "IntentoExtra_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "Evaluacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aprendiz" ADD CONSTRAINT "Aprendiz_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "Ficha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resultado" ADD CONSTRAINT "Resultado_evaluacionId_fkey" FOREIGN KEY ("evaluacionId") REFERENCES "Evaluacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resultado" ADD CONSTRAINT "Resultado_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "Ficha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

