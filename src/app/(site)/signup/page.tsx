import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { signup } from "../login/actions";

export const metadata: Metadata = { title: "Join the family site" };

export default function SignupPage() {
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-semibold">Join the family site</h1>
      <p className="mb-6 mt-2 text-sm text-stone-600">
        A family admin approves each new account before it can see the tree or upload photos.
      </p>
      <AuthForm
        action={signup}
        submitLabel="Create account"
        fields={[
          { name: "full_name", label: "Full name", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Password (8+ characters)", type: "password", autoComplete: "new-password" },
        ]}
      />
      <p className="mt-6 text-sm text-stone-600">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-emerald-800 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
