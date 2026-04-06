import Link from "next/link";
import { JoinForm } from "@/components/JoinForm";
import { RedirectIfNoUser } from "@/components/RedirectIfNoUser";

export default function JoinPage() {
  return (
    <>
      <RedirectIfNoUser />
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-10">
        <h1 className="text-center text-xl font-semibold text-zinc-900">Start a chat</h1>
        <p className="mt-2 text-center text-sm text-zinc-500">
          Enter your friend&apos;s username, or paste a chat code they shared.
        </p>
        <JoinForm />
        <p className="mt-6 text-center text-sm">
          <Link href="/" className="text-blue-600 underline-offset-2 hover:underline">
            Change my name
          </Link>
        </p>
      </main>
    </>
  );
}
