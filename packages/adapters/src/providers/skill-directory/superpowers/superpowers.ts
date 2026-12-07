import type { PluginTextReader } from "../../../integrations/plugin-connectors.js";
import type { SkillDirectorySource } from "../../../integrations/skill-directory/skill-directory-source.js";
import { repositorySkillSource } from "../../../integrations/skill-directory/skill-repository.js";

/** A library of software development skills, under the MIT license. */
export function superpowersSkills(read?: PluginTextReader): SkillDirectorySource {
  return repositorySkillSource(
    {
      id: "superpowers",
      label: "Superpowers",
      homepage: "https://github.com/obra/superpowers",
      repository: "https://github.com/obra/superpowers",
      roots: ["skills"],
    },
    read,
  );
}
