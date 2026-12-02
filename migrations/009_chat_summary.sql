-- Resumen acumulado de la conversación, usado como memoria del chat cuando
-- `chat_summary_enabled` está activo. Vacío significa "sin resumen todavía".
ALTER TABLE chats ADD COLUMN IF NOT EXISTS summary TEXT NOT NULL DEFAULT '';
