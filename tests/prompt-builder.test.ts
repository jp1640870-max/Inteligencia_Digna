import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildMessages } from "../lib/prompt-builder.js";

function expectedToday(): string {
  return new Date().toLocaleDateString("es-MX", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

describe("buildMessages", () => {
  it("incluye la fecha de HOY (no congelada a nivel de módulo)", () => {
    const messages = buildMessages([], "hola");
    assert.equal(messages[0].role, "system");
    assert.match(messages[0].content as string, new RegExp(`Hoy es ${expectedToday()}\\.`));
  });

  it("dos construcciones usan la fecha actual en ambas", () => {
    const a = buildMessages([], "uno");
    const b = buildMessages([], "dos", undefined, "contexto de proyecto");
    for (const m of [a, b]) {
      assert.ok((m[0].content as string).includes(`Hoy es ${expectedToday()}`));
    }
    assert.ok((b[0].content as string).includes("CONTEXTO DEL PROYECTO:"));
  });

  it("agrega el mensaje de usuario al final", () => {
    const messages = buildMessages([{ role: "user", text: "previo" }], "nuevo");
    assert.equal(messages.length, 3);
    assert.equal(messages[2].role, "user");
    assert.equal(messages[2].content, "nuevo");
  });

  it("inyecta la identidad del Heart y el resumen del chat en el prompt de sistema", () => {
    const messages = buildMessages(
      [],
      "hola",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "IDENTIDAD DEL HEART ACTIVO:\nActúa como el Heart \"Analista\".",
      "El usuario pidió comparar dos proveedores.",
    );
    const system = messages[0].content as string;
    assert.match(system, /IDENTIDAD DEL HEART ACTIVO/);
    assert.match(system, /Analista/);
    assert.match(system, /RESUMEN DE LA CONVERSACIÓN ANTERIOR/);
    assert.match(system, /comparar dos proveedores/);
  });

  it("no agrega secciones de memoria cuando no hay Heart ni resumen", () => {
    const messages = buildMessages([], "hola");
    const system = messages[0].content as string;
    assert.doesNotMatch(system, /IDENTIDAD DEL HEART ACTIVO/);
    assert.doesNotMatch(system, /RESUMEN DE LA CONVERSACIÓN ANTERIOR/);
  });
});
