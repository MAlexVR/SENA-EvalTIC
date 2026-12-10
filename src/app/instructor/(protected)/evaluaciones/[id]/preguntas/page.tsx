import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireInstructor } from '@/lib/auth-utils';
import { prisma } from '@/lib/prisma';
import { PreguntasEditor } from '@/components/organisms/PreguntasEditor';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/molecules/PageHeader';
import { listaRA } from '@/lib/resultados-aprendizaje';
import type { PreguntaBanco } from '@/lib/banco-preguntas';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function PreguntasPage({ params }: Props) {
  const session = await requireInstructor();
  const { id } = await params;

  const evaluacion = await prisma.evaluacion.findFirst({
    where: { id, instructorId: session.user.instructorId },
    select: {
      id: true,
      nombre: true,
      preguntas: true,
      codigoRA: true,
      resultadoAprendizaje: true,
      resultadosAprendizaje: true,
      config: true,
    },
  });

  if (!evaluacion) notFound();

  const preguntas = evaluacion.preguntas as PreguntaBanco[];
  const distribucion =
    (evaluacion.config as { distribucionPreguntas?: Record<string, number> }).distribucionPreguntas ?? {};

  return (
    <div className="space-y-5">
      <PageHeader
        title="Banco de preguntas"
        description={evaluacion.nombre}
        breadcrumb={{ href: '/instructor/evaluaciones', label: 'Evaluaciones' }}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/instructor/evaluaciones/${id}`}>Cambiar preguntas por tipo</Link>
          </Button>
        }
      />

      <PreguntasEditor
        evaluacionId={id}
        evaluacionNombre={evaluacion.nombre}
        initialPreguntas={preguntas}
        resultadosAprendizaje={listaRA(evaluacion)}
        distribucion={distribucion}
      />
    </div>
  );
}
