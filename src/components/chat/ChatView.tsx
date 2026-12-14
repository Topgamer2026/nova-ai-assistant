import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { MODEL_LABEL, pickModel } from "@/lib/models";

type Msg = { id: string; role: "user" | "assistant"; content: string };
type Status = "ready" | "submitted" | "streaming" | "error";

export function ChatView({ threadId, signedIn, initial = [] }: { threadId?: string; signedIn: boolean; initial?: Msg[] }) {
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [status, setStatus] = useState<Status>("ready");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const abortRef = useRef<AbortController | null>(null);
  const started = useRef(false);

  async function send(text: string, history: Msg[]) {
    if (signedIn && !threadId) {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data, error } = await supabase
        .from("threads")
        .insert({ user_id: u.user.id, title: text.slice(0, 60) })
        .select("id")
        .single();
      if (error || !data) return void toast.error("Couldn't start a new chat.");
      sessionStorage.setItem(`pending:${data.id}`, text);
      await qc.invalidateQueries({ queryKey: ["threads"] });
      navigate({ to: "/c/$threadId", params: { threadId: data.id } });
      return;
    }
    const next = [...history, { id: crypto.randomUUID(), role: "user" as const, content: text }];
    const aid = crypto.randomUUID();
    setMessages(next);
    setStatus("submitted");
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const { data: s } = await supabase.auth.getSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", ...(s.session ? { authorization: `Bearer ${s.session.access_token}` } : {}) },
        body: JSON.stringify({ threadId, messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text());
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = "";
      setStatus("streaming");
      setMessages([...next, { id: aid, role: "assistant", content: "" }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        setMessages([...next, { id: aid, role: "assistant", content: full }]);
      }
      setStatus("ready");
      if (threadId) qc.invalidateQueries({ queryKey: ["threads"] });
    } catch (e) {
      if ((e as Error).name === "AbortError") return setStatus("ready");
      setStatus("error");
      toast.error((e as Error).message || "The AI couldn't respond.");
    }
  }

  useEffect(() => {
    if (!threadId || started.current) return;
    started.current = true;
    const pending = sessionStorage.getItem(`pending:${threadId}`);
    if (pending) {
      sessionStorage.removeItem(`pending:${threadId}`);
      void send(pending, initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  const busy = status === "submitted" || status === "streaming";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="min-h-0">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-8">
          {messages.length === 0 ? (
            <ConversationEmptyState>
              <div className="space-y-3">
                <h1 className="font-serif text-5xl italic text-foreground">What are we working on?</h1>
                <p className="text-sm text-muted-foreground">
                  Code, math, writing, research — ask anything. {signedIn ? "Your chats are saved." : "Guest chats aren't saved — sign in to keep them and unlock Lumen Pro."}
                </p>
              </div>
            </ConversationEmptyState>
          ) : (
            messages.map((m) => (
              <Message from={m.role} key={m.id}>
                <MessageContent>
                  {m.role === "assistant" ? <MessageResponse>{m.content}</MessageResponse> : <p className="whitespace-pre-wrap">{m.content}</p>}
                </MessageContent>
              </Message>
            ))
          )}
          {status === "submitted" && <Shimmer>Thinking…</Shimmer>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <PromptInput onSubmit={(msg) => { const t = msg.text?.trim(); if (t && !busy) void send(t, messages); }}>
          <PromptInputTextarea autoFocus placeholder="Message Lumen…" />
          <PromptInputFooter>
            <PromptInputTools>
              <span className="px-2 text-xs text-muted-foreground">{MODEL_LABEL[pickModel(signedIn)]}</span>
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={() => abortRef.current?.abort()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
