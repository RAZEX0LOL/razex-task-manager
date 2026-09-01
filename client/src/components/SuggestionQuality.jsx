import clsx from "clsx";
import { FiCpu } from "react-icons/fi";
import { useGetSuggestionStatsQuery } from "../redux/slices/api/taskApiSlice";

const SOURCE_LABELS = {
  openai: "AI-модель",
  heuristic: "Эвристика",
};

const Metric = ({ hint, label, tone, value }) => (
  <div className='rounded-md bg-surface-muted p-4'>
    <p className='text-xs text-content-muted'>{label}</p>
    <p className={clsx("mt-2 text-2xl font-semibold", tone || "text-content")}>{value}</p>
    {hint && <p className='mt-1 text-xs text-content-muted'>{hint}</p>}
  </div>
);

// Раньше о качестве подбора можно было рассуждать только на словах:
// теперь видно, как часто руководитель соглашается с рекомендацией.
const SuggestionQuality = () => {
  const { data, isLoading } = useGetSuggestionStatsQuery();
  const stats = data?.stats;

  if (isLoading) return null;

  if (!stats?.decided) {
    return (
      <section className='rounded-md bg-surface p-5'>
        <div className='mb-2 flex items-center gap-2 text-content'>
          <FiCpu className='text-violet-400' />
          <h3 className='text-lg font-semibold'>Качество AI-подбора</h3>
        </div>
        <p className='text-sm text-content-muted'>
          Пока нет завершённых рекомендаций. Воспользуйтесь подбором исполнителей
          при создании задачи — статистика соберётся автоматически.
          {stats?.pending ? ` Ожидают решения: ${stats.pending}.` : ""}
        </p>
      </section>
    );
  }

  return (
    <section className='rounded-md bg-surface p-5'>
      <div className='mb-4 flex items-center justify-between gap-3'>
        <div className='flex items-center gap-2 text-content'>
          <FiCpu className='text-violet-400' />
          <h3 className='text-lg font-semibold'>Качество AI-подбора</h3>
        </div>
        <span className='text-sm text-content-muted'>
          решений: {stats.decided}
          {stats.pending ? ` · ожидают: ${stats.pending}` : ""}
        </span>
      </div>

      <div className='grid grid-cols-2 gap-3 xl:grid-cols-4'>
        <Metric
          hint='назначен кто-то из предложенных'
          label='Принято рекомендаций'
          tone='text-emerald-400'
          value={`${stats.acceptanceRate}%`}
        />
        <Metric
          hint='назначен первый кандидат'
          label='Попадание в топ-1'
          tone='text-blue-400'
          value={`${stats.topHitRate}%`}
        />
        <Metric label='Из списка' value={stats.outcomes.listed} />
        <Metric
          label='Мимо рекомендаций'
          tone='text-rose-400'
          value={stats.outcomes.rejected}
        />
      </div>

      {stats.bySource.length > 0 && (
        <div className='mt-4'>
          <p className='mb-2 text-xs uppercase tracking-wide text-content-muted'>
            По источнику рекомендации
          </p>
          <div className='flex flex-col gap-2'>
            {stats.bySource.map((row) => (
              <div
                className='flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-muted px-3 py-2 text-sm'
                key={row.source}
              >
                <span className='text-content'>
                  {SOURCE_LABELS[row.source] || row.source}
                </span>
                <span className='text-content-muted'>
                  принято {row.acceptanceRate}% из {row.total} · средняя уверенность{" "}
                  {Math.round(row.averageConfidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.byRole.length > 0 && (
        <div className='mt-4'>
          <p className='mb-2 text-xs uppercase tracking-wide text-content-muted'>
            По рекомендованному направлению
          </p>
          <div className='flex flex-wrap gap-2'>
            {stats.byRole.map((row) => (
              <span
                className='rounded-full bg-surface-muted px-3 py-1 text-xs text-content-secondary'
                key={row.role}
              >
                {row.role}: {row.acceptanceRate}% ({row.accepted}/{row.total})
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default SuggestionQuality;
