import { NextRequest, NextResponse } from "next/server";
import { getUserIdFromRequest } from "@/lib/auth";
import { addChatToProject, getProjectById } from "@/lib/projects";
import { countChatsByUser, createChat } from "@/lib/db";
import { getNumberConfig } from "@/lib/runtime-config";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getUserIdFromRequest();
  if (!userId) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await getProjectById(id);
  if (!project || project.user_id !== userId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await _req.json();
  const chatId = crypto.randomUUID();
  const title = body.title || "Nueva conversación";

  // Límite de chats por usuario (`max_chats_per_user`). 0 = sin límite.
  const maxChats = await getNumberConfig("max_chats_per_user", 0, { min: 0 });
  if (maxChats > 0 && (await countChatsByUser(userId)) >= maxChats) {
    return NextResponse.json(
      { error: `Has alcanzado el límite de ${maxChats} chats. Borra alguno para crear otro.` },
      { status: 403 },
    );
  }

  await createChat(chatId, userId, title);
  await addChatToProject(id, chatId);

  return NextResponse.json({ id: chatId, title, projectId: id });
}
