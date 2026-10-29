import { visibleSuggestions } from '../../../supabase/functions/_shared/guided-study';
import type { ResearchArtifact } from '../../../supabase/functions/_shared/learning-workflows';
import type { WorkspaceState } from './contracts';

export function unreadResearch(state: WorkspaceState): ResearchArtifact[] {
  const excluded = new Set([...(state.closedArtifactIds || []), ...(state.reviewedArtifactIds || [])]);
  return visibleSuggestions(state.artifacts.filter((artifact): artifact is ResearchArtifact => artifact.kind === 'research'),state.hiddenSuggestions,[...excluded]);
}

export function canPresentResearch(state: WorkspaceState): boolean {
  const active = state.artifacts.find(artifact => artifact.id === state.activeId);
  return !state.checkpointId && active?.kind !== 'session' && active?.kind !== 'assessment';
}
