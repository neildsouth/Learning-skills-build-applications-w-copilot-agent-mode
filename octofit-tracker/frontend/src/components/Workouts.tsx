import { CapabilityCard } from './CapabilityCard.js';
import { useApiData } from '../hooks/useApiData.js';

type WorkoutSuggestion = { title: string; focus: string; minutes: number; difficulty: string; reason: string };
type WorkoutResponse = { suggestions: WorkoutSuggestion[] };

export default function Workouts() {
  const path = `/api/workouts/suggestions/${encodeURIComponent('mona@example.com')}`;
  const { data, error, loading } = useApiData<WorkoutResponse>(path);
  const suggestions = data?.suggestions ?? [];

  return (
    <CapabilityCard
      title="Workout suggestions"
      description="Recommend workouts from activity patterns."
      loading={loading}
      error={error}
      empty={!loading && !error && suggestions.length === 0}
      emptyMessage="No workout suggestions yet."
    >
      <ul className="list-group">
        {suggestions.map((suggestion) => (
          <li className="list-group-item" key={suggestion.title}>
            <strong>{suggestion.title}</strong> - {suggestion.focus} - {suggestion.minutes} minutes - {suggestion.difficulty}
            <p className="mb-0">{suggestion.reason}</p>
          </li>
        ))}
      </ul>
    </CapabilityCard>
  );
}
