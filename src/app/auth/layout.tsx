import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { hasSession } from "@/lib/session";

export default async function AuthLayout({ children }: LayoutProps<"/auth">) {
  if (await hasSession()) redirect("/dashboard");
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      {children}
    </div>
  );
}
