/**
 * The Postgres `LISTEN`/`NOTIFY` channel for "this event changed". The payload is the event's
 * id and nothing else: open dashboards refetch their data through the normal, authorised
 * endpoint (ADR 0020).
 */
export const EVENT_CHANGES_CHANNEL = "comeby_event_changes";
