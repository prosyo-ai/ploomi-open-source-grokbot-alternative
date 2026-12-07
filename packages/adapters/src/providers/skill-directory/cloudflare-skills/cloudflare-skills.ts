import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** Cloudflare's skills for building on its platform, under the Apache 2.0 license. */
export function cloudflareSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "cloudflare-skills",
      label: "Cloudflare Skills",
      homepage: "https://github.com/cloudflare/skills",
      repository: "https://github.com/cloudflare/skills",
      roots: ["skills"],
    },
    read,
  );
}
