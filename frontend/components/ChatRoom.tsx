"use client";

import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { API_BASE, WS_BASE } from "@/lib/config";
import { loadUser } from "@/lib/session";

export type ChatMessage = {
  id: string;
  sender: string;
  message: string;
  createdAt: string;
};

type Props = {
  conversationId: string;
  initialPeerUsername?: string;
};

export function ChatRoom({ conversationId, initialPeerUsername }: Props) {
  const [user, setUser] = useState<ReturnType<typeof loadUser>>(null);
  const [peerLabel, setPeerLabel] = useState(initialPeerUsername ?? "Chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [connected, setConnected] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const lastTypingEmitRef = useRef(false);

  useLayoutEffect(() => {
    setUser(loadUser());
  }, []);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, peerTyping, scrollToBottom]);

  useEffect(() => {
    const me = loadUser();
    if (!me) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/conversations/${encodeURIComponent(conversationId)}/messages?userId=${encodeURIComponent(me.id)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load chat");
        if (cancelled) return;
        setMessages(data.messages ?? []);
        if (data.peerUsername) setPeerLabel(data.peerUsername);
      } catch (e) {
        if (!cancelled)
          setLoadError(e instanceof Error ? e.message : "Could not load chat");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  useEffect(() => {
    const me = loadUser();
    if (!me) return;

    const socket = io(WS_BASE, {
      transports: ["websocket", "polling"],
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    socket.on("message:new", (msg: ChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on(
      "typing:update",
      (p: {
        conversationId: string;
        userId: string;
        username?: string;
        typing: boolean;
      }) => {
        if (p.conversationId !== conversationId) return;
        if (p.userId === me.id) return;
        setPeerTyping(Boolean(p.typing));
      }
    );

    socket.on(
      "presence:peer",
      (p: { conversationId: string; online: boolean }) => {
        if (p.conversationId !== conversationId) return;
        setPeerOnline(p.online);
      }
    );

    socket.on(
      "presence:user",
      (p: {
        conversationId: string;
        userId: string;
        online: boolean;
      }) => {
        if (p.conversationId !== conversationId) return;
        if (p.userId === me.id) return;
        setPeerOnline(p.online);
      }
    );

    socket.emit(
      "conversation:join",
      { conversationId, userId: me.id },
      (ack?: { ok: boolean; error?: string }) => {
        if (ack && !ack.ok && ack.error)
          setLoadError((prev) => prev || ack.error || "Could not join room");
      }
    );

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [conversationId]);

  function emitTypingStart() {
    const me = loadUser();
    const s = socketRef.current;
    if (!me || !s?.connected || lastTypingEmitRef.current) return;
    lastTypingEmitRef.current = true;
    s.emit("typing:start", {
      conversationId,
      userId: me.id,
      username: me.username,
    });
  }

  function emitTypingStop() {
    const me = loadUser();
    const s = socketRef.current;
    if (!me || !s?.connected) return;
    lastTypingEmitRef.current = false;
    s.emit("typing:stop", { conversationId, userId: me.id });
  }

  function scheduleTypingStop() {
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(() => {
      emitTypingStop();
      typingStopTimerRef.current = null;
    }, 1200);
  }

  function onChangeText(v: string) {
    setText(v);
    if (!v.trim()) {
      emitTypingStop();
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      return;
    }
    emitTypingStart();
    scheduleTypingStop();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const me = loadUser();
    const s = socketRef.current;
    const trimmed = text.trim();
    if (!me || !s?.connected || !trimmed) return;

    emitTypingStop();
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }

    setSendError("");
    s.emit(
      "message:send",
      { conversationId, userId: me.id, message: trimmed },
      (ack?: { ok: boolean; error?: string; message?: ChatMessage }) => {
        if (ack && !ack.ok)
          setSendError(ack.error || "Message did not send");
        else if (ack?.ok && ack.message)
          setMessages((prev) => {
            if (prev.some((m) => m.id === ack.message!.id)) return prev;
            return [...prev, ack.message!];
          });
      }
    );
    setText("");
  }

  async function copyInviteLink() {
    const url = `${window.location.origin}/chat/${conversationId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copy this link for your friend:", url);
    }
  }

  if (!user) return null;

  if (loadError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 py-8">
        <p className="text-center text-sm text-red-600">{loadError}</p>
        <Link
          href="/join"
          className="mt-6 text-center text-sm text-blue-600 underline-offset-2 hover:underline"
        >
          Back to chats
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-200/80 bg-white/90 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/70">
        <Link
          href="/join"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg text-blue-600 hover:bg-zinc-100"
          aria-label="Back"
        >
          ‹
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold text-zinc-900">
            {peerLabel}
          </h1>
          <p className="truncate text-xs text-zinc-500">
            {connected
              ? peerOnline
                ? "Online"
                : "Offline"
              : "Connecting…"}
            {peerTyping ? " · typing…" : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copyInviteLink()}
          className="shrink-0 rounded-lg px-3 py-2 text-xs font-medium text-blue-600 hover:bg-zinc-100"
        >
          Copy link
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <ul className="flex flex-col gap-2">
          {messages.map((m) => {
            const mine = m.sender === user.username;
            return (
              <li
                key={m.id}
                className={`flex ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    mine
                      ? "rounded-br-md bg-[var(--bubble-me)] text-white"
                      : "rounded-bl-md bg-[var(--bubble-them)] text-[var(--text)]"
                  }`}
                >
                  {!mine ? (
                    <p className="mb-0.5 text-[11px] font-medium text-zinc-500">
                      {m.sender}
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap break-words">{m.message}</p>
                  <p
                    className={`mt-1 text-[10px] ${
                      mine ? "text-white/70" : "text-zinc-400"
                    }`}
                  >
                    {new Date(m.createdAt).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div ref={bottomRef} />
      </div>

      <footer className="shrink-0 border-t border-zinc-200/80 bg-white/95 px-4 py-3 backdrop-blur">
        {sendError ? (
          <p className="mb-2 text-center text-xs text-red-600">{sendError}</p>
        ) : null}
        <form
          ref={formRef}
          onSubmit={onSubmit}
          className="flex items-end gap-2"
        >
          <textarea
            className="max-h-32 min-h-[44px] flex-1 resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 shadow-sm outline-none ring-blue-500 placeholder:text-zinc-400 focus:ring-2"
            placeholder="Message…"
            rows={1}
            value={text}
            onChange={(e) => onChangeText(e.target.value)}
            onBlur={() => emitTypingStop()}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                formRef.current?.requestSubmit();
              }
            }}
          />
          <button
            type="submit"
            disabled={!text.trim() || !connected}
            className="h-[44px] shrink-0 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}
