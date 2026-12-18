/** Read the planner's CSS colour tokens so charts follow light/dark mode. */
export function cssVar(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

export function baseChartOptions(extra: Record<string, unknown> = {}) {
    const ink3 = cssVar('--ink-3');
    const line = cssVar('--line');
    return {
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { labels: { color: cssVar('--ink-2'), boxWidth: 12, usePointStyle: true } }, tooltip: { intersect: false, mode: 'index' } },
        scales: {
            x: { ticks: { color: ink3, font: { size: 11 } }, grid: { display: false }, border: { color: line } },
            y: { ticks: { color: ink3, font: { size: 11 } }, grid: { color: line }, border: { display: false }, beginAtZero: true }
        },
        ...extra
    };
}
