import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { Logo } from "@/components/logo";
import { SignedOutNotice } from "@/components/signed-out-notice";
import { getI18n } from "@/lib/i18n/server";
import { login } from "./actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getI18n();
  const l = t.auth.login;
  const fields = [
    { name: "email", label: l.email, type: "email", autoComplete: "email" },
    { name: "password", label: l.password, type: "password", autoComplete: "current-password" },
  ];
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:mt-4 sm:p-9">
      <Logo size={64} className="mb-4" />
      <h1 className="mb-6 text-3xl sm:text-4xl">{l.title}</h1>
      {/* The form works right away; `next` and the error notice come from the URL. */}
      <Suspense fallback={<AuthForm action={login} submitLabel={l.submit} fields={fields} />}>
        <LoginForm searchParams={searchParams} fields={fields} />
      </Suspense>
      <p className="mt-6 text-sm text-stone-600">
        {l.newHere}{" "}
        <Link href="/signup" className="font-medium text-emerald-800 hover:underline">
          {l.createAccount}
        </Link>
      </p>
    </div>
  );
}

async function LoginForm({
  searchParams,
  fields,
}: Pick<PageProps<"/login">, "searchParams"> & { fields: { name: string; label: string; type: string; autoComplete: string }[] }) {
  const [{ next, error, reason }, { t }] = await Promise.all([searchParams, getI18n()]);

  return (
    <>
      <SignedOutNotice reason={reason} />
      {error === "link" && <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">{t.auth.login.linkExpired}</p>}
      <AuthForm action={login} submitLabel={t.auth.login.submit} fields={fields} next={typeof next === "string" ? next : undefined} />
    </>
  );
}
