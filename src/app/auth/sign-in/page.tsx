import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign in · PokéTrade Binder" };

export default function SignInPage() {
  return <AuthForm mode="sign-in" />;
}
