/*
  Warnings:

  - A unique constraint covering the columns `[reply_to_message_id]` on the table `messages` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[conversation_id,client_request_id]` on the table `messages` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "client_request_id" UUID,
ADD COLUMN     "reply_to_message_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "messages_reply_to_message_id_key" ON "messages"("reply_to_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "messages_conversation_id_client_request_id_key" ON "messages"("conversation_id", "client_request_id");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_reply_to_message_id_fkey" FOREIGN KEY ("reply_to_message_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
