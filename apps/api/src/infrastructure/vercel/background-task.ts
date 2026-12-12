import {
  waitUntil,
} from "@vercel/functions";

/**
 * Registers asynchronous work that may continue after
 * the HTTP response has been returned.
 *
 * Vercel keeps the function invocation alive until the
 * registered promise settles or the function reaches its
 * execution-duration limit.
 *
 * Keeping this behind an infrastructure adapter prevents
 * Vercel-specific runtime APIs from leaking into the
 * document domain/service layer.
 */
export function scheduleBackgroundTask(
  task: Promise<void>,
): void {
  waitUntil(
    task,
  );
}