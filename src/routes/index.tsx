import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/chat/AppShell";
import { ChatView } from "@/components/chat/ChatView";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Lumen — free AI assistant for code, math and writing" },
      { name: "description", content: "Chat with Lumen for free. Sign in to save chats and unlock the Pro model." },
      { property: "og:title", content: "Lumen — free AI assistant" },
      { property: "og:description", content: "Coding, math, writing and research help. Free, with optional accounts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { session, loading } = useSession();
  return (
    <AppShell session={session}>
      {!loading && <ChatView key={session ? "member" : "guest"} signedIn={!!session} />}
    </AppShell>
  );
}
