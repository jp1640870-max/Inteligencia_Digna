import { setChatSummary } from "./db";
import { appendHeartMemory } from "./hearts";
import { getChatModel, ollamaChat } from "./ollama";
import { getBooleanConfig } from "./runtime-config";
import type { Agent, Msg } from "@/types";

/**
 * Memoria de chat: resumen acumulado (`chat_summary_enabled`) y memoria
 * persistente de Hearts (`heart_memory_enabled`).
 *
 * Ambas funciones están pensadas para ejecutarse después de cerrar el stream:
 * nunca deben bloquear ni romper la respuesta visible al usuario.
 */

const SUMMARY_MAX_MESSAGES = 16;
const SUMMARY_MAX_MESSAGE_CHARS = 1500;
const SUMMARY_MAX_CHARS = 2000;
const HEART_MEMORY_MAX_CHARS = 4000;
const HEART_MEMORY_MESSAGE_CHARS = 500;

export type ChatMemoryFeature = "chat_summary_enabled" | "heart_memory_enabled";

/** Lee una bandera de configuración. Si la BD falla, la feature queda apagada. */
export async function isFeatureEnabled(feature: ChatMemoryFeature): Promise<boolean> {
  return getBooleanConfig(feature, false);
}

function clip(value: string | undefined, maxChars: number): string {
  const text = (value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function transcriptFor(messages: Msg[]): string {
  return messages
    .slice(-SUMMARY_MAX_MESSAGES)
    .map((message) => {
      const role = message.role === "ai" ? "Asistente" : "Usuario";
      return `${role}: ${clip(message.text, SUMMARY_MAX_MESSAGE_CHARS)}`;
    })
    .filter((line) => !line.endsWith(": "))
    .join("\n");
}

/**
 * Regenera el resumen acumulado de un chat a partir del resumen anterior y de
 * los últimos mensajes. Se guarda en `chats.summary` para inyectarlo en el
 * prompt de la siguiente petición.
 */
export async function refreshChatSummary(params: {
  chatId: string;
  previousSummary?: string;
  messages: Msg[];
  model?: string;
}): Promise<void> {
  try {
    if (!(await isFeatureEnabled("chat_summary_enabled"))) return;

    const lastMessage = params.messages[params.messages.length - 1];
    if (lastMessage?.role === "ai" && lastMessage.text === "No se pudo responder.") {
      return;
    }

    const transcript = transcriptFor(params.messages);
    if (!transcript) return;

    const previous = clip(params.previousSummary, SUMMARY_MAX_CHARS);
    const prompt = [
      previous ? `Resumen previo:\n${previous}` : "Resumen previo: (ninguno)",
      `Conversación reciente:\n${transcript}`,
      "Escribe el resumen actualizado de toda la conversación.",
    ].join("\n\n");

    const summary = await ollamaChat(
      params.model || getChatModel(),
      [
        {
          role: "system",
          content:
            "Resume conversaciones en español. Devuelve SOLO el resumen, sin encabezados ni comentarios. " +
            "Usa tercera persona, máximo 900 caracteres, y conserva nombres, decisiones, preferencias y datos " +
            "útiles para continuar la conversación. No inventes información.",
        },
        { role: "user", content: prompt },
      ],
      { temperature: 0.2, max_tokens: 400 },
    );

    const cleaned = summary.trim();
    if (!cleaned) return;
    await setChatSummary(params.chatId, cleaned.slice(0, SUMMARY_MAX_CHARS));
  } catch {
    // La memoria es un extra: si falla, el chat sigue funcionando.
  }
}

/**
 * Añade el intercambio a la memoria persistente del Heart. Solo se escribe
 * cuando el Heart pertenece al usuario (ver `appendHeartMemory`).
 */
export async function rememberHeartExchange(params: {
  heart: Agent | null;
  userId: string;
  userMessage: string;
  assistantReply: string;
}): Promise<void> {
  try {
    const { heart } = params;
    if (!heart || heart.user_id !== params.userId) return;
    if (!params.assistantReply || params.assistantReply === "No se pudo responder.") return;
    if (!(await isFeatureEnabled("heart_memory_enabled"))) return;

    const date = new Date().toISOString().slice(0, 10);
    const userText = clip(params.userMessage, HEART_MEMORY_MESSAGE_CHARS);
    const replyText = clip(params.assistantReply, HEART_MEMORY_MESSAGE_CHARS);
    if (!userText && !replyText) return;

    const entry = `- ${date} — Usuario: ${userText}\n  Heart: ${replyText}`;
    await appendHeartMemory(
      heart.id,
      params.userId,
      entry,
      HEART_MEMORY_MAX_CHARS,
    );
  } catch {
    // Igual que el resumen: nunca interrumpe la respuesta.
  }
}
