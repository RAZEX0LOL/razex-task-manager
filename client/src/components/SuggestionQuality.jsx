import { FiCpu } from "react-icons/fi";
import { useGetSuggestionStatsQuery } from "../redux/slices/api/taskApiSlice";

const SOURCE_LABELS = { openai: "AI-модель", heuristic: "Эвристика" };

const SuggestionQuality = () => {
  const { data, isLoading, error } = useGetSuggestionStatsQuery();
  const stats = data?.stats;
  if (isLoading || error) return null;
  return (
    <details className='border-b border-line pb-4'>
      <summary className='flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm text-content-secondary hover:text-brand'>
        <FiCpu size={16} />
        <span className='flex-1 font-medium'>
          Качество подбора исполнителей
        </span>
        <span className='text-xs text-content-muted'>
          Решений: {stats?.decided || 0}
        </span>
      </summary>
      {!stats?.decided ? (
        <p className='py-4 text-sm text-content-muted'>
          Нет оценённых рекомендаций
          {stats?.pending ? `. Ожидают решения: ${stats.pending}` : ""}.
        </p>
      ) : (
        <div className='mt-4 space-y-4'>
          <div className='grid grid-cols-2 border-y border-line py-2 xl:grid-cols-4'>
            {[
              {
                label: "Принято рекомендаций",
                value: stats.acceptanceRate + "%",
              },
              {
                label: "Выбран первый кандидат",
                value: stats.topHitRate + "%",
              },
              { label: "Назначено из списка", value: stats.outcomes.listed },
              {
                label: "Выбран другой сотрудник",
                value: stats.outcomes.rejected,
              },
            ].map((item) => (
              <div key={item.label} className='ui-stat'>
                <p className='text-xs text-content-muted'>{item.label}</p>
                <p className='mt-2 text-2xl font-semibold tabular-nums'>
                  {item.value}
                </p>
              </div>
            ))}
          </div>
          {(stats.bySource || []).map((row) => (
            <div
              key={row.source}
              className='flex flex-wrap justify-between gap-2 border-b border-line py-2 text-xs'
            >
              <span>{SOURCE_LABELS[row.source] || row.source}</span>
              <span className='text-content-muted'>
                Принято {row.acceptanceRate}% из {row.total} · уверенность{" "}
                {Math.round(row.averageConfidence * 100)}%
              </span>
            </div>
          ))}
          <div className='flex flex-wrap gap-2'>
            {(stats.byRole || []).map((row) => (
              <span
                key={row.role}
                className='ui-badge bg-surface-muted text-content-secondary'
              >
                {row.role}: {row.acceptanceRate}% ({row.accepted}/{row.total})
              </span>
            ))}
          </div>
        </div>
      )}
    </details>
  );
};

export default SuggestionQuality;
