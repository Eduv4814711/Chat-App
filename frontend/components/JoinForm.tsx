"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { API_BASE } from "@/lib/config";
import { loadUser } from "@/lib/session";

export function JoinForm() {
  const router = useRouter();
  const [peer, setPeer] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const user = loadUser();
    if (!user) {
      router.replace("/");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/conversations/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, peer: peer.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not open chat");
      const q = new URLSearchParams({ peer: data.peerUsername });
      router.push(`/chat/${data.conversationId}?${q.toString()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-10 flex flex-col gap-3">
      <label className="text-sm font-medium text-zinc-700">Friend username or chat code</label>
      <input
        className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-zinc-900 shadow-sm outline-none ring-blue-500 placeholder:text-zinc-400 focus:ring-2"
        placeholder="friend name or UUID"
        value={peer}
        onChange={(e) => setPeer(e.target.value)}
        autoComplete="off"
        autoFocus
      />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={loading || !peer.trim()}
        className="mt-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Opening…" : "Open chat"}
      </button>
    </form>
  );
}
