import { NextResponse } from "next/server";
import {
  requireCapability,
} from "@/lib/auth";
import { getHeartById, updateHeart, deleteHeart, logAudit } from "@/lib/db";
import { getNumberConfig } from "@/lib/runtime-config";
import { isHeartMemoryEnabled } from "@/lib/hearts";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { allowed, status } = await requireCapability("hearts.manage");
  if (!allowed) {
    return NextResponse.json({ error: "No autorizado" }, { status });
  }

  const { id } = await params;
  const heart = await getHeartById(id);
  if (!heart) {
    return NextResponse.json({ error: "Heart no encontrado" }, { status: 404 });
  }

  return NextResponse.json(heart);
}

function countKnowledgeFiles(value: unknown): number {
  let list: unknown = value;
  if (typeof list === "string") {
    const trimmed = list.trim();
    if (trimmed === "") return 0;
    try { list = JSON.parse(trimmed); } catch { return trimmed.split(",").filter((x) => x.trim() !== "").length; }
  }
  if (Array.isArray(list)) return list.length;
  return 0;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { allowed, status } = await requireCapability("hearts.manage");
  if (!allowed) {
    return NextResponse.json({ error: "No autorizado" }, { status });
  }

  const { id } = await params;
  const data = await req.json();

  delete data.id;

  // `heart_memory_enabled`: si la memoria persistente está desactivada,
  // no se modifica `agent_memory`.
  if (!(await isHeartMemoryEnabled())) {
    delete data.agent_memory;
  }

  // Límite de archivos de conocimiento por Heart (`max_knowledge_files_per_heart`).
  // 0 = sin límite.
  if (Object.prototype.hasOwnProperty.call(data, "knowledge_files")) {
    const maxKnowledge = await getNumberConfig("max_knowledge_files_per_heart", 0, { min: 0 });
    if (maxKnowledge > 0) {
      const count = countKnowledgeFiles(data.knowledge_files);
      if (count > maxKnowledge) {
        return NextResponse.json(
          { error: `Máximo ${maxKnowledge} archivos de conocimiento por Heart (recibidos ${count}).` },
          { status: 400 },
        );
      }
    }
  }

  await updateHeart(id, data);

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { allowed, status, user } = await requireCapability("hearts.manage");
  if (!allowed || !user) {
    return NextResponse.json({ error: "No autorizado" }, { status });
  }

  const { id } = await params;
  const heart = await getHeartById(id);
  if (heart) {
    await logAudit(user.id, "delete_heart", `Heart eliminado: ${heart.name}`);
  }
  await deleteHeart(id);

  return NextResponse.json({ success: true });
}
