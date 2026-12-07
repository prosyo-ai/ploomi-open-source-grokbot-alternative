import type { ModelCatalogEntry, ModelCredential } from "@ploomi/contracts";
import type { ConnectedModelChoice } from "@ploomi/core";
import { connectedModelChoices } from "@ploomi/core";
import { localizeModelEntry } from "@ploomi/i18n/model-provider";

export { modelOptionKey, parseModelOptionKey } from "@ploomi/core";

/** The models the connected credentials can run, as one list for a picker. */
export function connectedModelOptions(
  credentials: ModelCredential[],
  catalog: ModelCatalogEntry[],
): ConnectedModelChoice[] {
  return connectedModelChoices(credentials, catalog.map(localizeModelEntry));
}
