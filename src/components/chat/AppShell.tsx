import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import type { Session } from "@supabase/supabase-js";

export function AppShell({ session, children }: { session: Session | null; children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: threads = [] } = useQuery({
    queryKey: ["threads", session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from("threads").select("id,title,updated_at").order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }
  return (
    <div className="flex h-dvh bg-background text-foreground">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
        <div className="flex items-center justify-between p-4">
          <Link to="/" className="font-serif text-2xl italic text-primary">Lumen</Link>
          <Button asChild size="icon-sm" variant="ghost" aria-label="New chat"><Link to="/"><Plus className="size-4" /></Link></Button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2">
          {session ? (
            threads.length ? threads.map((t) => (
              <Link key={t.id} to="/c/$threadId" params={{ threadId: t.id }} className="block truncate rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground" activeProps={{ className: "bg-secondary text-foreground" }}>
                {t.title || "New chat"}
              </Link>
            )) : <p className="px-3 text-xs text-muted-foreground">No saved chats yet.</p>
          ) : (
            <p className="px-3 text-xs text-muted-foreground">Sign in to save your chats and use Lumen Pro.</p>
          )}
        </nav>
        <div className="border-t border-border p-3">
          {session ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-muted-foreground">{session.user.email}</span>
              <Button size="icon-sm" variant="ghost" onClick={signOut} aria-label="Sign out"><LogOut className="size-4" /></Button>
            </div>
          ) : (
            <Button asChild className="w-full"><Link to="/auth">Sign in</Link></Button>
          )}
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-2 md:hidden">
          <Link to="/" className="font-serif text-xl italic text-primary">Lumen</Link>
          {session ? <Button size="sm" variant="ghost" onClick={signOut}>Sign out</Button> : <Button asChild size="sm"><Link to="/auth">Sign in</Link></Button>}
        </header>
        <div className="min-h-0 flex-1">{children}</div>
      </main>
    </div>
  );
}
