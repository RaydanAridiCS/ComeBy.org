import { logger } from "@/lib/logger";
import type { JobName, JobPayloads, JobQueue } from "../jobs/types";
import { reportError } from "../monitoring/error-reporting";

/**
 * Queues work that follows a change which is already saved: an alert to the host, an email to
 * guests. If the queue fails, that is logged and reported but not thrown, because the change
 * did happen, and showing an error would make people do it twice. Returns whether it was queued.
 */
export async function queueFollowUp<K extends JobName>(
  jobs: JobQueue,
  name: K,
  data: JobPayloads[K],
): Promise<boolean> {
  try {
    await jobs.enqueue(name, data);
    return true;
  } catch (error) {
    logger.error({ err: error, job: name }, "Could not queue follow-up work");
    void reportError(error, { source: "job", job: name });
    return false;
  }
}
