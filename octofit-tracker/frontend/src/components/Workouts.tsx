import { CapabilityCard } from './CapabilityCard.js';
import { getJson } from '../api/client.js';
import { useApiData } from '../hooks/useApiData.js';

type WorkoutSuggestion = { title: string; focus: string; minutes: number; difficulty: string; reason: string };
type WorkoutResponse = { suggestions: WorkoutSuggestion[] };
const loadWorkouts = () => getJson<WorkoutResponse>(`/api/workouts/suggestions/${encodeURIComponent('mona@example.com')}`);

export default function Workouts() {
  const { data, error, loading } = useApiData(loadWorkouts);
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
