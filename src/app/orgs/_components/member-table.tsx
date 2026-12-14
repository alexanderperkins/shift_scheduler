import { changeRoleAction, removeMemberAction } from "@/app/orgs/actions";
import { input, smallButton, smallDangerButton } from "@/app/organizer/_components/styles";
import { ROLES, type OrgMember } from "@/lib/domain/org-admin";
import { ROLE_LABELS } from "@/lib/format/role-label";

/**
 * The org's members, each with a role form and a remove button. Both are plain form posts, so they
 * work before JavaScript loads. The server checks the admin role and the last-admin rule again.
 */
export function MemberTable({
  orgId,
  members,
  currentUserId,
}: {
  orgId: string;
  members: readonly OrgMember[];
  currentUserId: string;
}) {
  return (
    <ul className="m-0 list-none p-0">
      {members.map((member) => (
        <li
          key={member.userId}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ops-line px-4 py-3 first:border-t-0"
        >
          <div className="min-w-0 flex-[1_1_200px]">
            <p className="m-0 text-sm font-semibold">
              {member.name}
              {member.userId === currentUserId && (
                <span className="font-normal text-ops-muted"> (you)</span>
              )}
            </p>
            <p className="m-0 mt-0.5 text-xs text-ops-muted">{ROLE_LABELS[member.role]}</p>
          </div>
          <form action={changeRoleAction} className="flex items-center gap-2">
            <input type="hidden" name="orgId" value={orgId} />
            <input type="hidden" name="userId" value={member.userId} />
            <select
              name="role"
              defaultValue={member.role}
              aria-label={`Role for ${member.name}`}
              className={`${input} h-[30px] w-auto py-0 text-xs`}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
            <button type="submit" className={smallButton}>
              Save role
            </button>
          </form>
          <form action={removeMemberAction}>
            <input type="hidden" name="orgId" value={orgId} />
            <input type="hidden" name="userId" value={member.userId} />
            <button type="submit" className={smallDangerButton}>
              Remove
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
