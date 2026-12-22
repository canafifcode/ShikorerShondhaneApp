import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { adminLogin } from "./actions";

export const metadata: Metadata = { title: "Admin login", robots: { index: false } };

export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;

  return (
    <div className="flex flex-1 items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Shikorer Shondhane
        </p>
        <h1 className="mb-6 mt-1 text-2xl font-semibold text-slate-900">Admin panel</h1>
        <AuthForm
          action={adminLogin}
          tone="admin"
          submitLabel="Sign in"
          next={typeof next === "string" ? next : undefined}
          fields={[
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
          ]}
        />
      </div>
    </div>
  );
}
