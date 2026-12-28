import type { BoothThemeDoc } from "@memori-abadi/contracts";

/** Picture URLs a look's preview needs (server and client). */
export const lookAssetMap = (doc: BoothThemeDoc): Record<string, string> =>
  Object.fromEntries([doc.logo?.assetId, doc.background?.assetId].filter((x): x is string => Boolean(x)).map((id) => [id, `/api/designs/assets/${id}`]));
