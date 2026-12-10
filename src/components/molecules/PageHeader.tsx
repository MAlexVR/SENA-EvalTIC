import Link from "next/link";

/** Same title block on every instructor screen. */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: { href: string; label: string };
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {breadcrumb && (
          <p className="mb-1 text-xs text-sena-gray-dark/70">
            <Link href={breadcrumb.href} className="underline-offset-2 hover:underline">
              {breadcrumb.label}
            </Link>{" "}
            /
          </p>
        )}
        <h1 className="text-2xl font-bold text-sena-blue break-words">{title}</h1>
        {description && (
          <div className="mt-0.5 text-sm text-sena-gray-dark/70">{description}</div>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
