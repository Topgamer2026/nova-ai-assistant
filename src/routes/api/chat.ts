import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";
import { pickModel } from "@/lib/models";

type ChatMsg = { role: "user" | "assistant"; content: string };

const INSTRUCTIONS = `You are Lumen, a brilliant, friendly general-purpose AI assistant.
You excel at coding (any language, debugging, architecture), math, writing, research, analysis, brainstorming and explaining things clearly.
Think carefully before answering. Be accurate; say when you're unsure. Use Markdown: headings, lists, tables, and fenced code blocks with a language tag.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { messages?: ChatMsg[]; threadId?: string };
        try {
          body = await request.json();
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        const messages = (body.messages ?? [])
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .slice(-60);
        const last = messages[messages.length - 1];
        if (!last || last.role !== "user" || !last.content.trim()) {
          return new Response("Missing message", { status: 400 });
        }

        // Optional account: verify the bearer if one was sent.
        let userId: string | null = null;
        let sb: ReturnType<typeof createClient<Database>> | null = null;
        const authHeader = request.headers.get("authorization");
        if (authHeader?.startsWith("Bearer ")) {
          const token = authHeader.slice(7);
          sb = createClient<Database>(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
          });
          const { data } = await sb.auth.getUser(token);
          userId = data.user?.id ?? null;
        }

        const threadId = userId && body.threadId ? body.threadId : null;
        if (threadId && sb && userId) {
          const { data: thread, error } = await sb.from("threads").select("id").eq("id", threadId).maybeSingle();
          if (error || !thread) return new Response("Chat not found", { status: 404 });
          const { error: insErr } = await sb
            .from("messages")
            .insert({ thread_id: threadId, user_id: userId, role: "user", content: last.content });
          if (insErr) {
            console.error("save user message failed", insErr);
            return new Response("Could not save message", { status: 500 });
          }
        }

        const input = messages.map((m) => ({ role: m.role, content: m.content }));
        const model = pickModel(!!userId);
        let stream;
        try {
          stream =
            model === "openai/gpt-6.3-astra"
              ? await streamResponse({ model: "openai/gpt-6.3-astra", instructions: INSTRUCTIONS, input, reasoning: { effort: "medium" } })
              : await streamResponse({ model: "openai/gpt-6-astra", instructions: INSTRUCTIONS, input, reasoning: { effort: "low" } });
        } catch (e: unknown) {
          console.error("gateway error", e);
          const status = e instanceof GatewayError && e.httpStatus ? e.httpStatus : 500;
          const msg = status === 429 ? "Too many requests, try again in a moment." : status === 402 ? "AI credits ran out." : "The AI couldn't respond.";
          return new Response(msg, { status });
        }

        const encoder = new TextEncoder();
        const out = new ReadableStream<Uint8Array>({
          async start(controller) {
            let full = "";
            try {
              for await (const ev of stream) {
                if (ev.type === "response.output_text.delta") {
                  full += ev.delta;
                  controller.enqueue(encoder.encode(ev.delta));
                }
              }
            } catch (e) {
              console.error("stream error", e);
              controller.enqueue(encoder.encode("\n\n_Something went wrong while answering._"));
            }
            if (threadId && sb && userId && full) {
              const { error } = await sb
                .from("messages")
                .insert({ thread_id: threadId, user_id: userId, role: "assistant", content: full });
              if (error) console.error("save assistant message failed", error);
              await sb.from("threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
            }
            controller.close();
          },
        });
        return new Response(out, {
          headers: { "content-type": "text/plain; charset=utf-8", "x-model": model },
        });
      },
    },
  },
});
