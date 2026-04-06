import Link from "next/link";
import { UsernameForm } from "@/components/UsernameForm";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-10">
      <h1 className="text-center text-2xl font-semibold tracking-tight text-zinc-900">
        Friends Chat
      </h1>
      <p className="mt-2 text-center text-sm text-zinc-500">
        Private 1-on-1 messages. Enter your name to begin.
      </p>
      <UsernameForm />
      <p className="mt-8 text-center text-xs text-zinc-400">
        Already have an account on this device?{" "}
        <Link href="/join" className="text-blue-600 underline-offset-2 hover:underline">
          Start or join a chat
        </Link>
      </p>
    </main>
  );
}
