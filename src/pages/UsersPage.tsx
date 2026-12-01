import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { toast } from "sonner";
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
      <div className="rounded-2xl border border-slate-200/75 bg-white p-10 text-center text-sm text-slate-500">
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
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Atur hak akses akun antara Admin, Operator, dan Peninjau (AT-01).
      </p>

      <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
        {users === undefined ? (
          <div className="h-32 animate-pulse bg-slate-50" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-5 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Email / Username</th>
                  <th className="px-4 py-3 font-medium">Terdaftar</th>
                  <th className="px-4 py-3 font-medium">Peran</th>
                  <th className="px-5 py-3 font-medium">Ubah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-blue-50/30">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {u.displayName}
                      {u._id === currentUser?._id && (
                        <span className="ml-1.5 text-[11px] text-blue-600">
                          (Anda)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-500">
                      {u.username}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400">
                      {formatWibDate(u.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-5 py-3.5">
                      <Select
                        aria-label={`Ubah peran ${u.displayName}`}
                        value={u.role}
                        onChange={(e) =>
                          handleRoleChange(
                            u._id,
                            e.target.value as "admin" | "operator" | "reviewer",
                          )
                        }
                        className="h-8 max-w-[140px] text-xs"
                      >
                        <option value="admin">Admin</option>
                        <option value="operator">Operator</option>
                        <option value="reviewer">Peninjau</option>
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
