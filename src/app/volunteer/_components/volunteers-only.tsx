type VolunteersOnlyProps = {
  title: string;
  message: string;
};

/** Shown to visitors who aren't a volunteer of any org. Hiding content is not access control: the server checks the role. */
export function VolunteersOnly({ title, message }: VolunteersOnlyProps) {
  return (
    <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{message}</p>
    </div>
  );
}
