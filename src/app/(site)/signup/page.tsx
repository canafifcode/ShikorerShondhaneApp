import Link from "next/link";
import type { Metadata } from "next";
import { SignupForm } from "@/components/signup-form";
import { getI18n } from "@/lib/i18n/server";
import { signup } from "../login/actions";

export const metadata: Metadata = { title: "Join the family site" };

export default async function SignupPage() {
  const { t } = await getI18n();
  const s = t.auth.signup;
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold">{s.title}</h1>
      <p className="mb-8 mt-2 text-sm text-stone-600">{s.intro}</p>
      <SignupForm action={signup} />
      <p className="mt-6 text-sm text-stone-600">
        {s.haveAccount}{" "}
        <Link href="/login" className="font-medium text-emerald-800 hover:underline">
          {s.logIn}
        </Link>
      </p>
    </div>
  );
}
