"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { User } from "@prisma/client";
import { Field, SelectField } from "@/components/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callApi, useErrorText } from "@/lib/api-client";
import { ALL_ROLES } from "@/lib/auth/permissions";

type Row = Pick<User, "id" | "name" | "phone" | "role" | "active">;

export function UserAdmin({ users, currentUserId }: { users: Row[]; currentUserId: string }) {
  const t = useTranslations("users");
  const common = useTranslations("common");
  const roles = useTranslations("roles");
  const router = useRouter();
  const errorText = useErrorText();
  const [form, setForm] = useState<{ user?: Row } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "PATCH", body: unknown) {
    const result = await callApi("/api/users", method, body);
    setError(result.ok ? null : errorText(result.error));
    if (result.ok) {
      setForm(null);
      router.refresh();
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const user = form?.user;
    if (!user) {
      return send("POST", { name: data.get("name"), phone: data.get("phone"), role: data.get("role"), password });
    }
    await send("PATCH", {
      id: user.id,
      name: data.get("name"),
      // Disabled for yourself, so absent from the form.
      role: data.get("role") ?? undefined,
      password: password || undefined,
    });
  }

  const editingSelf = form?.user?.id === currentUserId;

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h1 className="mr-auto text-2xl font-semibold">{t("title")}</h1>
        <Button onClick={() => setForm({})}>{t("add")}</Button>
      </div>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {form && (
        <Card>
          <CardHeader>
            <CardTitle>{t(form.user ? "edit" : "add")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form key={form.user?.id ?? "new"} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <Field label={t("name")} name="name" required maxLength={80} defaultValue={form.user?.name} />
              <Field label={t("phone")} name="phone" type="tel" required pattern="[6-9][0-9]{9}" disabled={!!form.user} defaultValue={form.user?.phone} />
              <SelectField label={t("role")} name="role" disabled={editingSelf} defaultValue={form.user?.role ?? "CLERK"}>
                {ALL_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roles(role)}
                  </option>
                ))}
              </SelectField>
              {!editingSelf && (
                <Field label={t(form.user ? "newPassword" : "password")} name="password" type="password" autoComplete="new-password" required={!form.user} minLength={8} />
              )}
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit">{common("save")}</Button>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>
                  {common("cancel")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("phone")}</TableHead>
            <TableHead>{t("role")}</TableHead>
            <TableHead>{common("status")}</TableHead>
            <TableHead>{common("actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell>
                {user.name} {user.id === currentUserId && <Badge variant="outline">{t("you")}</Badge>}
              </TableCell>
              <TableCell>{user.phone}</TableCell>
              <TableCell>{roles(user.role)}</TableCell>
              <TableCell>
                <Badge variant={user.active ? "default" : "secondary"}>{common(user.active ? "active" : "inactive")}</Badge>
              </TableCell>
              <TableCell className="space-x-2">
                <Button size="sm" variant="outline" onClick={() => setForm({ user })}>
                  {common("edit")}
                </Button>
                {user.id !== currentUserId && (
                  <Button size="sm" variant="ghost" onClick={() => send("PATCH", { id: user.id, active: !user.active })}>
                    {t(user.active ? "deactivate" : "activate")}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
