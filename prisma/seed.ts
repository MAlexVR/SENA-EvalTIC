import { config } from "dotenv";
config({ path: ".env.local" });
import { PrismaClient } from "../src/generated/prisma/client";
import { createDatabaseAdapter } from "../src/lib/db-adapter";
import bcrypt from "bcryptjs";
import { generarCodigo } from "../src/lib/codigo-acceso";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const preguntasData = require("../src/data/preguntas.json");

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL no está definido (entorno o .env.local)");
}
const adapter = createDatabaseAdapter(process.env.DATABASE_URL);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma = new PrismaClient({ adapter } as any);

async function main() {
  const seedPassword = process.env.INSTRUCTOR_SEED_PASSWORD;
  if (!seedPassword) {
    throw new Error(
      "❌ INSTRUCTOR_SEED_PASSWORD no está definido (entorno o .env.local)\n" +
        "   Agrega: INSTRUCTOR_SEED_PASSWORD=tu-contraseña-segura"
    );
  }

  const seedEmail = process.env.INSTRUCTOR_SEED_EMAIL;
  if (!seedEmail) {
    throw new Error(
      "❌ INSTRUCTOR_SEED_EMAIL no está definido (entorno o .env.local)\n" +
        "   Agrega: INSTRUCTOR_SEED_EMAIL=tu-email@organizacion.edu.co"
    );
  }

  const hashedPassword = await bcrypt.hash(seedPassword, 12);

  // findFirst + create evita upsert (que usa transacciones, no soportadas en HTTP mode)
  let instructor = await prisma.instructor.findFirst({
    where: { email: seedEmail },
  });
  if (!instructor) {
    instructor = await prisma.instructor.create({
      data: {
        email: seedEmail,
        nombre: process.env.INSTRUCTOR_SEED_NOMBRE ?? "Administrador EvalTIC",
        password: hashedPassword,
        isAdmin: true,
      },
    });
  }

  let evaluacion = await prisma.evaluacion.findFirst({
    where: { id: "seed-evaluacion-001" },
  });
  if (!evaluacion) {
    evaluacion = await prisma.evaluacion.create({
      data: {
        id: "seed-evaluacion-001",
        nombre: "Investigación Formativa — Competencia 38199",
        descripcion:
          "Evaluación de conocimientos sobre investigación formativa según referentes técnicos del SENA",
        competencia:
          "ORIENTAR INVESTIGACIÓN FORMATIVA SEGÚN REFERENTES TÉCNICOS",
        codigoCompetencia: "38199",
        resultadoAprendizaje:
          "PROPONER SOLUCIONES A LAS NECESIDADES DEL CONTEXTO SEGÚN RESULTADOS DE LA INVESTIGACIÓN",
        codigoRA: "580873",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        preguntas: preguntasData.preguntas as any,
        activa: true,
        config: {
          timeLimitMinutes: 30,
          passingScorePercentage: 65,
          umbralAntiplagio: { medio: 2, alto: 3 },
          distribucionPreguntas: {
            seleccion_unica: 5,
            seleccion_multiple: 3,
            emparejamiento: 2,
          },
          aleatorizarOpciones: true,
        },
        instructorId: instructor.id,
      },
    });
  }

  let ficha = await prisma.ficha.findFirst({
    where: { instructorId: instructor.id, numero: "2501234" },
  });
  if (!ficha) {
    ficha = await prisma.ficha.create({
      data: {
        id: "seed-ficha-001",
        numero: "2501234",
        programa:
          "Tecnólogo en Implementación de Infraestructura de Tecnologías de la Información y las Comunicaciones",
        descripcion: "Ficha de ejemplo creada por el seed",
        instructorId: instructor.id,
      },
    });
  }

  const asignacionExiste = await prisma.asignacion.findFirst({
    where: { fichaId: ficha.id, evaluacionId: evaluacion.id },
  });
  if (!asignacionExiste) {
    await prisma.asignacion.create({
      data: { fichaId: ficha.id, evaluacionId: evaluacion.id, codigoAcceso: generarCodigo() },
    });
  }

  // Seed AppConfig defaults (idempotent)
  const senderEmailExiste = await prisma.appConfig.findFirst({
    where: { clave: "senderEmail" },
  });
  if (!senderEmailExiste) {
    await prisma.appConfig.create({
      data: { clave: "senderEmail", valor: "EvalTIC SENA <onboarding@resend.dev>" },
    });
  }

  console.log("\n✅ Seed completado exitosamente");
  console.log("──────────────────────────────────────");
  console.log("  Instructor:", instructor.email, `(${instructor.nombre})`);
  console.log("  Contraseña: [valor de INSTRUCTOR_SEED_PASSWORD]");
  console.log("  Admin:", instructor.isAdmin);
  console.log("  Evaluación:", evaluacion.nombre);
  console.log("  Ficha de ejemplo: 2501234");
  console.log("──────────────────────────────────────");
  console.log("  → Inicia sesión en /instructor/login");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
