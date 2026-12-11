import { db } from "./db";

export async function nextQuoteNumber() {
  const last = await db.quoteRequest.aggregate({ _max: { number: true } });
  return (last._max.number ?? 1000) + 1;
}
