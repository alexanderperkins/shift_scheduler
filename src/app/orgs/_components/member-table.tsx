import { changeRoleAction, removeMemberAction } from "@/app/orgs/actions";
import { input, roleBadge, smallButton, smallDangerButton } from "@/app/orgs/_components/styles";
import { ROLES, type OrgMember } from "@/lib/domain/org-admin";
import { ROLE_LABELS } from "@/lib/format/role-label";

/**
 * The org's members: names and roles only. When `editable` (org admins), each row also has a role
 * form and a remove button. Both are plain form posts, so they work before JavaScript loads, and the
 * server checks the admin role and the last-admin rule again.
 */
export function MemberTable({
  orgId,
  members,
  currentUserId,
  editable,
}: {
  orgId: string;
  members: readonly OrgMember[];
  currentUserId: string;
  editable: boolean;
}) {
  return (
    <ul className="m-0 list-none p-0">
      {members.map((member) => (
        <li
          key={member.userId}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#e5e5e0] px-5 py-3 first:border-t-0"
        >
          <p className="m-0 min-w-0 flex-[1_1_200px] text-[15px] font-semibold">
            {member.name}
            {member.userId === currentUserId && (
              <span className="font-normal text-[#5f5f58]"> (you)</span>
            )}
          </p>
          {editable ? (
            <>
              <form action={changeRoleAction} className="flex items-center gap-2">
                <input type="hidden" name="orgId" value={orgId} />
                <input type="hidden" name="userId" value={member.userId} />
                <select
                  name="role"
                  defaultValue={member.role}
                  aria-label={`Role for ${member.name}`}
                  className={`${input} w-auto py-1.5 text-sm`}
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
            </>
          ) : (
            <span className={roleBadge}>{ROLE_LABELS[member.role]}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
