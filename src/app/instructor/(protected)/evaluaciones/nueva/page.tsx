import { requireInstructor } from "@/lib/auth-utils";
import { EvaluacionFormTemplate } from "@/components/templates/EvaluacionFormTemplate";
import { PageHeader } from "@/components/molecules/PageHeader";

export const metadata = {
  title: "Nueva Evaluación — EvalTIC Instructor",
};

export default async function NuevaEvaluacionPage() {
  await requireInstructor();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nueva evaluación"
        description="Datos, banco de preguntas y reglas de la prueba."
        breadcrumb={{ href: "/instructor/evaluaciones", label: "Evaluaciones" }}
      />

      <EvaluacionFormTemplate mode="create" />
    </div>
  );
}
