import type { Metadata } from "next";
import { AuthPage } from "@/components/auth-form";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sign up free",
  description:
    "Create a free ClipForge account: your first clip set is free, no card. Turn one long video into captioned vertical clips.",
  alternates: { canonical: absoluteUrl("/signup") },
};

export default function SignupPage() {
  return <AuthPage mode="signup" />;
}
