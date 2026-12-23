import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { login } from "./actions";

export const metadata: Metadata = { title: "Log in" };

const FIELDS = [
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-6 text-2xl font-semibold">Log in</h1>
      {/* The form works right away; `next` and the error notice come from the URL. */}
      <Suspense fallback={<AuthForm action={login} submitLabel="Log in" fields={FIELDS} />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
      <p className="mt-6 text-sm text-stone-600">
        New here?{" "}
        <Link href="/signup" className="font-medium text-emerald-800 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

async function LoginForm({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;

  return (
    <>
      {error === "link" && (
        <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          That link has expired or was already used. Log in, or sign up again.
        </p>
      )}
      <AuthForm
        action={login}
        submitLabel="Log in"
        fields={FIELDS}
        next={typeof next === "string" ? next : undefined}
      />
    </>
  );
}
