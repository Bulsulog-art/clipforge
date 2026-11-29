import type { Metadata } from "next";
import { AuthPage } from "@/components/auth-form";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to ClipForge with a magic link or Google.",
  alternates: { canonical: absoluteUrl("/login") },
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
