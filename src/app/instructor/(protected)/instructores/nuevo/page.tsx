import { redirect } from "next/navigation";
import { requireInstructor } from "@/lib/auth-utils";
import { NuevoInstructorForm } from "@/components/templates/NuevoInstructorForm";
import { PageHeader } from "@/components/molecules/PageHeader";

export const metadata = {
  title: "Nuevo Instructor — EvalTIC Admin",
};

export default async function NuevoInstructorPage() {
  const session = await requireInstructor();

  if (!session.user.isAdmin) {
    redirect("/instructor/dashboard");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nuevo instructor"
        breadcrumb={{ href: "/instructor/instructores", label: "Instructores" }}
      />

      <NuevoInstructorForm />
    </div>
  );
}
