import { z } from "zod";

/** Operators work in different places, so times are UTC and say so. */
export const utcMinute = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** `?page=` of an admin list. Anything that isn't a sensible page number means the first page. */
export const pageParam = z.coerce.number().int().min(1).max(10_000).catch(1);
