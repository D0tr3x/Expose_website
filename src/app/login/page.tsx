import { redirect } from "next/navigation";
import { isStudioAuthed } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isStudioAuthed()) redirect("/studio");
  return (
    <main className="login-wrap">
      <LoginForm />
    </main>
  );
}
