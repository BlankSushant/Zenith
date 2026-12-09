import { useAnalyticsSummaryQuery } from '@/src/hooks/useProductivityQueries';
import { formatDuration } from '@/src/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';

export function AnalyticsPage() {
  const { data, isLoading, error } = useAnalyticsSummaryQuery();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-xl border border-zinc-200 bg-white animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-red-600">
          {(error as Error)?.message || 'Failed to load analytics.'}
        </CardContent>
      </Card>
    );
  }

  const { summary, habits } = data;
  const maxTrendMinutes = Math.max(
    60,
    ...summary.dailyTrends.map((d) =>
      Math.max(d.plannedMinutes, d.actualMinutes)
    )
  );

  return (
    <div className="space-y-6">
      {/* Top 4 Deterministic Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Session Completion (14d)
            </p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
              {summary.sessionCompletionRate}%
            </p>
            <p className="text-xs text-zinc-500 font-mono tabular-nums">
              {summary.completedSessions} completed · {summary.missedSessions}{' '}
              missed · {summary.postponedSessions} postponed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Planned vs Actual Time
            </p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
              {formatDuration(summary.actualCompletedMinutes)}
            </p>
            <p className="text-xs text-zinc-500 font-mono tabular-nums">
              of {formatDuration(summary.plannedMinutes)} planned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Avg Session Length
            </p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
              {summary.avgCompletedSessionMinutes}m
            </p>
            <p className="text-xs text-zinc-500 font-mono tabular-nums">
              vs {summary.avgPlannedSessionMinutes}m planned average
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Primary Friction Area
            </p>
            <p className="text-2xl font-semibold text-zinc-900">
              {summary.mostMissedCategory || 'None'}
            </p>
            <p className="text-xs text-zinc-500">
              {summary.mostPostponedCategory
                ? `Most postponed: ${summary.mostPostponedCategory}`
                : 'No postponed sessions'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 7-Day Planned vs Actual Bar Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>7-Day Planned vs Actual Focus</CardTitle>
            <p className="text-xs text-zinc-500">
              Light bars indicate planned minutes; dark bars indicate actual
              completed minutes.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-3 items-end h-52 pt-4">
              {summary.dailyTrends.map((day) => {
                const plannedH = Math.round(
                  (day.plannedMinutes / maxTrendMinutes) * 100
                );
                const actualH = Math.round(
                  (day.actualMinutes / maxTrendMinutes) * 100
                );
                return (
                  <div
                    key={day.date}
                    className="flex flex-col items-center gap-2 h-full justify-end"
                  >
                    <div className="w-full flex items-end justify-center gap-1.5 h-36">
                      <div
                        title={`Planned: ${day.plannedMinutes}m`}
                        style={{ height: `${Math.max(4, plannedH)}%` }}
                        className="w-3 rounded-t bg-zinc-200 transition-all"
                      />
                      <div
                        title={`Actual: ${day.actualMinutes}m`}
                        style={{ height: `${Math.max(4, actualH)}%` }}
                        className="w-3 rounded-t bg-zinc-900 transition-all"
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-medium text-zinc-700">
                        {day.label}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {day.actualMinutes}m
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Category Performance (14d)</CardTitle>
            <p className="text-xs text-zinc-500">
              Completed vs missed sessions across subjects
            </p>
          </CardHeader>
          <CardContent>
            {summary.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-zinc-500 py-4">
                No session activity recorded yet.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                    <th className="py-2 text-left font-medium">Category</th>
                    <th className="py-2 text-right font-medium">Completed</th>
                    <th className="py-2 text-right font-medium">Missed</th>
                    <th className="py-2 text-right font-medium">Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {summary.categoryBreakdown.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 font-medium text-zinc-900">
                        {row.category}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {row.completed}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-red-600">
                        {row.missed}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-zinc-700">
                        {formatDuration(row.actualMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Habit Consistency Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Habit Consistency Overview</CardTitle>
        </CardHeader>
        <CardContent>
          {habits.length === 0 ? (
            <p className="text-sm text-zinc-500">No habits tracked yet.</p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {habits.map((h) => (
                <div
                  key={h._id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-900">
                      {h.title}
                    </p>
                    <p className="text-xs text-zinc-500">{h.category}</p>
                  </div>
                  <div className="flex items-center gap-6 text-xs font-mono tabular-nums text-zinc-700">
                    <span>Current: {h.stats.currentStreak}d</span>
                    <span>Longest: {h.stats.longestStreak}d</span>
                    <span>Rate: {h.stats.completionRate}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
