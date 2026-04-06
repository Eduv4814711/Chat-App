import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server } from "socket.io";
import { prisma } from "./db.js";
import {
  getOrCreateConversationWithPeer,
  listRecentMessages,
  peerDisplayName,
  upsertUserByRawUsername,
} from "./lib/conversations.js";

const PORT = Number(process.env.PORT) || 3001;

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: true,
  credentials: true,
});

fastify.post("/api/users", async (request, reply) => {
  const { username } = request.body ?? {};
  try {
    const user = await upsertUserByRawUsername(username);
    return { id: user.id, username: user.username };
  } catch (e) {
    return reply.status(400).send({ error: e.message });
  }
});

fastify.post("/api/conversations/join", async (request, reply) => {
  const { userId, peer } = request.body ?? {};
  try {
    if (!userId) throw new Error("userId required");
    const me = await prisma.user.findUnique({ where: { id: userId } });
    if (!me) throw new Error("User not found");

    const conv = await getOrCreateConversationWithPeer(userId, peer);
    const messages = await listRecentMessages(conv.id, 50);
    const friend = peerDisplayName(conv, userId);

    return {
      conversationId: conv.id,
      peerUsername: friend,
      messages: messages.map((m) => ({
        id: m.id,
        sender: m.sender.username,
        message: m.message,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  } catch (e) {
    return reply.status(400).send({ error: e.message });
  }
});

fastify.get("/api/conversations/:conversationId/messages", async (request, reply) => {
  const { conversationId } = request.params;
  const userId = request.query?.userId;
  try {
    if (!userId) throw new Error("userId required");
    const conv = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        OR: [{ participant1Id: userId }, { participant2Id: userId }],
      },
      include: { participant1: true, participant2: true },
    });
    if (!conv) throw new Error("Not allowed");
    const messages = await listRecentMessages(conv.id, 50);
    const friend = peerDisplayName(conv, userId);
    return {
      peerUsername: friend,
      messages: messages.map((m) => ({
        id: m.id,
        sender: m.sender.username,
        message: m.message,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  } catch (e) {
    return reply.status(400).send({ error: e.message });
  }
});

await fastify.listen({ port: PORT, host: "0.0.0.0" });

const io = new Server(fastify.server, {
  cors: { origin: true, credentials: true },
});

function roomName(conversationId) {
  return `conv:${conversationId}`;
}

io.on("connection", (socket) => {
  let activeConversationId = null;

  socket.on("conversation:join", async ({ conversationId, userId }, ack) => {
    try {
      if (!conversationId || !userId) throw new Error("conversationId and userId required");
      const conv = await prisma.conversation.findFirst({
        where: {
          id: conversationId,
          OR: [{ participant1Id: userId }, { participant2Id: userId }],
        },
        include: { participant1: true, participant2: true },
      });
      if (!conv) throw new Error("Not allowed");

      if (activeConversationId) socket.leave(roomName(activeConversationId));
      activeConversationId = conversationId;
      socket.join(roomName(conversationId));

      socket.data.userId = userId;
      socket.data.conversationId = conversationId;

      const room = roomName(conversationId);
      const peers = await io.in(room).fetchSockets();
      const otherId = conv.participant1Id === userId ? conv.participant2Id : conv.participant1Id;
      const peerAlreadyThere = peers.some((s) => s.id !== socket.id && s.data.userId === otherId);

      socket.emit("presence:peer", { conversationId, online: peerAlreadyThere });
      socket.to(room).emit("presence:user", { conversationId, userId, online: true });

      if (typeof ack === "function") ack({ ok: true });
    } catch (e) {
      if (typeof ack === "function") ack({ ok: false, error: e.message });
    }
  });

  socket.on("message:send", async ({ conversationId, userId, message }, ack) => {
    try {
      const text = String(message ?? "").trim();
      if (!text) throw new Error("Message empty");
      if (!conversationId || !userId) throw new Error("Missing fields");

      const conv = await prisma.conversation.findFirst({
        where: {
          id: conversationId,
          OR: [{ participant1Id: userId }, { participant2Id: userId }],
        },
      });
      if (!conv) throw new Error("Not allowed");

      const saved = await prisma.message.create({
        data: {
          conversationId,
          senderId: userId,
          message: text,
        },
        include: { sender: true },
      });

      const payload = {
        id: saved.id,
        sender: saved.sender.username,
        message: saved.message,
        createdAt: saved.createdAt.toISOString(),
      };
      io.to(roomName(conversationId)).emit("message:new", payload);
      if (typeof ack === "function") ack({ ok: true, message: payload });
    } catch (e) {
      if (typeof ack === "function") ack({ ok: false, error: e.message });
    }
  });

  socket.on("typing:start", ({ conversationId, userId, username }) => {
    if (!conversationId || !userId) return;
    socket.to(roomName(conversationId)).emit("typing:update", {
      conversationId,
      userId,
      username: username ?? "",
      typing: true,
    });
  });

  socket.on("typing:stop", ({ conversationId, userId }) => {
    if (!conversationId || !userId) return;
    socket.to(roomName(conversationId)).emit("typing:update", {
      conversationId,
      userId,
      username: "",
      typing: false,
    });
  });

  socket.on("disconnecting", () => {
    const cid = socket.data.conversationId;
    const uid = socket.data.userId;
    if (cid && uid) {
      socket.to(roomName(cid)).emit("typing:update", {
        conversationId: cid,
        userId: uid,
        typing: false,
      });
      socket.to(roomName(cid)).emit("presence:user", { conversationId: cid, userId: uid, online: false });
    }
  });
});

fastify.log.info(`API + WebSocket listening on ${PORT}`);
