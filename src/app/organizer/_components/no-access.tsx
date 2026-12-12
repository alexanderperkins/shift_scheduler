/** Shown instead of organizer data when the user is not an organizer or admin of the org. */
export function NoAccess() {
  return (
    <div className="rounded-lg border border-ops-line bg-ops-card p-6">
      <h1 className="m-0 text-xl font-semibold">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-sm text-ops-muted">
        Only organizers and org admins can create and edit events and shifts.
      </p>
    </div>
  );
}
