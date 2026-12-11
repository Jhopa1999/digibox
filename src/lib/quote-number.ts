import { db } from "./db";

type Reader = Pick<typeof db, "quoteRequest">;

export async function nextQuoteNumber(client: Reader = db) {
  const last = await client.quoteRequest.aggregate({ _max: { number: true } });
  return (last._max.number ?? 1000) + 1;
}
