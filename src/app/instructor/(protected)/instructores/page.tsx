import Link from "next/link";
import { redirect } from "next/navigation";
import { requireInstructor } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { InstructoresTable } from "@/components/organisms/InstructoresTable";
import { Button } from "@/components/ui/button";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/molecules/PageHeader";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Instructores — EvalTIC Admin",
};

const PAGE_SIZE = 20;

export default async function InstructoresPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const session = await requireInstructor();

  // Only admins can access this page
  if (!session.user.isAdmin) {
    redirect("/instructor/dashboard");
  }

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, parseInt(pageParam ?? "1", 10));
  const skip = (page - 1) * PAGE_SIZE;

  const [instructores, total] = await Promise.all([
    prisma.instructor.findMany({
      orderBy: { creadoEn: "asc" },
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        nombre: true,
        email: true,
        isAdmin: true,
        cuotaImagenesMB: true,
        creadoEn: true,
        _count: { select: { evaluaciones: true } },
      },
    }),
    prisma.instructor.count(),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const serialized = instructores.map((i) => ({
    ...i,
    creadoEn: i.creadoEn.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instructores"
        description={`Quién puede entrar al panel. ${total} en total.`}
        actions={
          <Button asChild className="bg-sena-green-dark hover:bg-sena-green-dark/90 text-white font-bold gap-2">
            <Link href="/instructor/instructores/nuevo">
              <UserPlus size={16} /> Nuevo instructor
            </Link>
          </Button>
        }
      />

      <InstructoresTable
        instructores={serialized}
        currentInstructorId={session.user.instructorId}
        pagination={{ page, totalPages }}
      />
    </div>
  );
}
