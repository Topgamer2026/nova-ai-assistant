import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/chat/AppShell";
import { ChatView } from "@/components/chat/ChatView";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/_authenticated/c/$threadId")({
  head: () => ({ meta: [{ title: "Chat — Lumen" }, { name: "description", content: "Your saved Lumen chat." }, { property: "og:title", content: "Chat — Lumen" }, { property: "og:description", content: "Your saved Lumen chat." }, { name: "robots", content: "noindex" }] }),
  component: ThreadPage,
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  const { session } = useSession();
  const { data, isLoading, error } = useQuery({
    queryKey: ["messages", threadId],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from("messages").select("id,role,content").eq("thread_id", threadId).order("created_at");
      if (error) throw error;
      return data.map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content }));
    },
  });
  return (
    <AppShell session={session}>
      {error ? <p className="p-8 text-sm text-destructive">Couldn't load this chat.</p> : isLoading || !data ? null : <ChatView key={threadId} threadId={threadId} signedIn initial={data} />}
    </AppShell>
  );
}
