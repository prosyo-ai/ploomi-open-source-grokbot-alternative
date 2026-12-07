import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { PageLoading } from "../../components/PageLoading";
import { ARTIFACT_LINK_SPACE_PARAM as SPACE_PARAM } from "../../lib/pages/artifact-open";
import { useSpaceQueries } from "../../lib/query/query";
import { selectSpace } from "../../lib/query/rpc";

/**
 * Opens a file link in the Space it names. A member switches to that Space first; anyone else
 * stays where they are, where the server finds no such file.
 */
export function ArtifactLinkSpace({ children }: { children: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const space = params.get(SPACE_PARAM);
  const navigation = useQuery({
    ...useSpaceQueries().spaces.list.queryOptions(),
    enabled: Boolean(space),
  });
  const current = navigation.data?.current.id;
  const member = navigation.data?.spaces.some(({ id }) => id === space) ?? false;
  const switching = Boolean(space) && member && space !== current;
  useEffect(() => {
    if (!space || (!navigation.data && !navigation.isError)) return;
    // Another Space is an auth boundary, so the app loads again inside it.
    if (switching && selectSpace(space)) {
      window.location.replace(`${window.location.pathname}${window.location.hash}`);
      return;
    }
    setParams(
      (next) => {
        next.delete(SPACE_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [space, switching, navigation.data, navigation.isError, setParams]);
  if (space && (switching || (!navigation.data && !navigation.isError))) return <PageLoading />;
  return children;
}
