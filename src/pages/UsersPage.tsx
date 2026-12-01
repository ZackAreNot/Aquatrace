import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ShieldAlert, Users } from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { RoleBadge } from "@/components/ui/status-badges";
import { extractErrorMessage, formatWibDateTime } from "@/lib/utils";

export function UsersPage() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const users = useQuery(
    api.users.listUsers,
    currentUser?.isAdmin ? {} : "skip",
  );
  const setUserRole = useMutation(api.users.setUserRole);

  if (currentUser && !currentUser.isAdmin) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
          <ShieldAlert className="h-8 w-8 text-rose-500" />
          <p className="text-sm font-semibold text-slate-900">
            Akses Khusus Admin
          </p>
          <p className="text-xs text-slate-500">
            Hanya akun Admin yang dapat mengelola peran Operator dan Peninjau.
          </p>
        </CardContent>
      </Card>
    );
  }

  const handleRoleChange = async (
    targetUserId: Id<"users">,
    role: "admin" | "operator" | "reviewer",
  ) => {
    try {
      await setUserRole({ targetUserId, role });
      toast.success("Peran akun berhasil diperbarui.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-700" />
            Manajemen Akun &amp; Hak Akses (AT-01)
          </CardTitle>
          <CardDescription>
            Ubah peran akun antara <strong>Admin</strong>,{" "}
            <strong>Operator</strong> (kelola lokasi, kontrol sesi &amp;
            aktuator, catatan, ekspor), dan <strong>Peninjau</strong> (hanya
            baca &amp; ekspor CSV).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {users === undefined ? (
            <div className="h-32 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Nama</th>
                    <th className="px-3 py-2.5 font-semibold">
                      Email / Username
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Terdaftar</th>
                    <th className="px-3 py-2.5 font-semibold">Peran Saat Ini</th>
                    <th className="pl-3 py-2.5 font-semibold">Ubah Peran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {users.map((u) => (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-semibold text-slate-900">
                        {u.displayName}
                        {u._id === currentUser?._id && (
                          <span className="ml-1.5 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-800">
                            Anda
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600">
                        {u.username}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatWibDateTime(u.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="pl-3 py-3">
                        <Select
                          aria-label={`Ubah peran untuk ${u.displayName}`}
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
                          className="h-8 max-w-[160px] text-xs"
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
        </CardContent>
      </Card>
    </div>
  );
}
