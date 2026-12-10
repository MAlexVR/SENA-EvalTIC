/**
 * Settings row: what the section is about on the left, its controls on the
 * right. Stacks on narrower screens.
 */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3 border-t border-sena-gray-dark/15 py-6 first:border-t-0 first:pt-0 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="text-base font-semibold text-sena-blue">{title}</h2>
        {description && (
          <div className="mt-1 text-sm text-sena-gray-dark/70">{description}</div>
        )}
      </div>
      <div className="min-w-0 rounded-lg border border-sena-gray-dark/10 bg-white p-4 md:p-5">
        {children}
      </div>
    </section>
  );
}
