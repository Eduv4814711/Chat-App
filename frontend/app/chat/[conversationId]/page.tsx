import { ChatRoom } from "@/components/ChatRoom";
import { RedirectIfNoUser } from "@/components/RedirectIfNoUser";

type Props = {
  params: Promise<{ conversationId: string }>;
  searchParams: Promise<{ peer?: string }>;
};

export default async function ChatPage({ params, searchParams }: Props) {
  const { conversationId } = await params;
  const { peer } = await searchParams;

  return (
    <>
      <RedirectIfNoUser />
      <ChatRoom
        conversationId={conversationId}
        initialPeerUsername={peer}
      />
    </>
  );
}
