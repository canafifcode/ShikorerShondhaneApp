import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SignedOutNotice } from "@/components/signed-out-notice";
import { Logo } from "@/components/logo";
import { adminLogin } from "./actions";

export const metadata: Metadata = { title: "Admin login", robots: { index: false } };

const FIELDS = [
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
];

export default function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <div className="flex flex-1 items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <Logo size={96} preload className="mb-4" />
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Shikorer Shondhane
        </p>
        <h1 className="mb-6 mt-1 text-2xl font-semibold text-slate-900">Admin panel</h1>
        <Suspense
          fallback={<AuthForm action={adminLogin} tone="admin" submitLabel="Sign in" fields={FIELDS} />}
        >
          <AdminLoginForm searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function AdminLoginForm({ searchParams }: Pick<PageProps<"/admin/login">, "searchParams">) {
  const { next, reason } = await searchParams;
  return (
    <>
      {reason === "denied" && (
        <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Access denied</p>
          <p className="mt-1">
            Only family admins can open the admin panel, and your account isn&apos;t an admin.{" "}
            <Link href="/" className="font-medium underline">
              Back to the site
            </Link>
          </p>
        </div>
      )}
      <SignedOutNotice reason={reason} tone="admin" />
      <AuthForm
        action={adminLogin}
        tone="admin"
        submitLabel="Sign in"
        fields={FIELDS}
        next={typeof next === "string" ? next : undefined}
      />
    </>
  );
}
