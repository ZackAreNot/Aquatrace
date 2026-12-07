import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Select } from "@/components/ui/input";
import { RoleBadge } from "@/components/ui/status-badges";
import { extractErrorMessage, formatWibDate } from "@/lib/utils";

export function UsersPage() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const users = useQuery(
    api.users.listUsers,
    currentUser?.isAdmin ? {} : "skip",
  );
  const setUserRole = useMutation(api.users.setUserRole);

  if (currentUser && !currentUser.isAdmin) {
    return (
      <div className="page-panel p-10 text-center text-sm text-[#526b79]">
        Halaman ini hanya dapat diakses oleh Admin.
      </div>
    );
  }

  const handleRoleChange = async (
    targetUserId: Id<"users">,
    role: "admin" | "operator" | "reviewer",
  ) => {
    try {
      await setUserRole({ targetUserId, role });
      toast.success("Peran akun diperbarui.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <p className="page-subtitle">
        Atur hak akses akun antara Admin, Operator, dan Peninjau (AT-01).
      </p>

      <div className="page-panel-flush">
        {users === undefined ? (
          <div className="h-36 animate-pulse bg-[#f4f8f9]" />
        ) : (
          <div className="aqua-table-wrap">
            <table className="aqua-table min-w-[580px]">
              <thead>
                <tr>
                  <th scope="col">Pengguna</th>
                  <th scope="col">Email / username</th>
                  <th scope="col">Terdaftar</th>
                  <th scope="col">Peran</th>
                  <th scope="col">Ubah peran</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const initials = u.displayName
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => Array.from(w)[0])
                    .join("");
                  return (
                    <tr key={u._id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden="true" className="operator-avatar">
                            {initials}
                          </span>
                          <span className="font-bold text-[#17394c]">
                            {u.displayName}
                            {u._id === currentUser?._id && (
                              <span className="ml-1.5 text-[11px] font-semibold text-[#226381]">
                                (Anda)
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="font-mono text-xs text-[#526b79]">
                        {u.username}
                      </td>
                      <td className="text-xs text-[#526b79]">
                        {formatWibDate(u.createdAt)}
                      </td>
                      <td>
                        <RoleBadge role={u.role} />
                      </td>
                      <td>
                        <Select
                          aria-label={`Ubah peran ${u.displayName}`}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(
                              u._id,
                              e.target.value as
                                | "admin"
                                | "operator"
                                | "reviewer",
                            )
                          }
                          className="h-8 max-w-[144px] text-xs"
                        >
                          <option value="admin">Admin</option>
                          <option value="operator">Operator</option>
                          <option value="reviewer">Peninjau</option>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
