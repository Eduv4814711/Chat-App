import { prisma } from "../db.js";
import { isUuid, normalizeUsername } from "./users.js";

function orderedParticipantIds(idA, idB) {
  return idA < idB ? [idA, idB] : [idB, idA];
}

export async function upsertUserByRawUsername(raw) {
  const username = normalizeUsername(raw);
  if (!username) throw new Error("Username required");
  return prisma.user.upsert({
    where: { username },
    update: {},
    create: { username },
  });
}

export async function getOrCreateConversationWithPeer(myUserId, peerRaw) {
  const me = await prisma.user.findUnique({ where: { id: myUserId } });
  if (!me) throw new Error("User not found");

  const peer = String(peerRaw ?? "").trim();
  if (!peer) throw new Error("Friend username or chat code required");

  if (isUuid(peer)) {
    const conv = await prisma.conversation.findFirst({
      where: {
        id: peer,
        OR: [{ participant1Id: myUserId }, { participant2Id: myUserId }],
      },
      include: {
        participant1: true,
        participant2: true,
      },
    });
    if (!conv) throw new Error("Chat not found or you are not a participant");
    return conv;
  }

  const peerUsername = normalizeUsername(peer);
  if (!peerUsername) throw new Error("Invalid friend username");
  if (peerUsername === me.username) {
    throw new Error("You cannot start a chat with yourself");
  }

  const peerUser = await prisma.user.upsert({
    where: { username: peerUsername },
    update: {},
    create: { username: peerUsername },
  });

  const [p1, p2] = orderedParticipantIds(myUserId, peerUser.id);

  return prisma.conversation.upsert({
    where: {
      participant1Id_participant2Id: { participant1Id: p1, participant2Id: p2 },
    },
    update: {},
    create: {
      participant1Id: p1,
      participant2Id: p2,
    },
    include: {
      participant1: true,
      participant2: true,
    },
  });
}

export async function listRecentMessages(conversationId, limit = 50) {
  const total = await prisma.message.count({ where: { conversationId } });
  const skip = Math.max(0, total - limit);
  return prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    skip,
    take: limit,
    include: { sender: true },
  });
}

export function peerDisplayName(conv, myUserId) {
  if (conv.participant1Id === myUserId) return conv.participant2.username;
  return conv.participant1.username;
}
