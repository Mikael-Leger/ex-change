// Historical rates, read straight from the browser: a free, key-less ECB API that allows CORS.
// (api.frankfurter.app redirects here without CORS headers, so it can't be used from a page.)
const HISTORY_API = "https://api.frankfurter.dev/v1";

export interface Point {
    date: string;
    rate: number;
}

function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export async function fetchHistory(from: string, to: string, days: number): Promise<Point[]> {
    // Same currency -> flat line at parity, no external call needed.
    if (from === to) {
        return Array.from({ length: days + 1 }, (_, i) => ({ date: daysAgo(days - i), rate: 1 }));
    }

    const query = new URLSearchParams({ from, to });
    const res = await fetch(`${HISTORY_API}/${daysAgo(days)}..${daysAgo(0)}?${query}`);
    if (!res.ok) throw new Error(`History API: ${res.status}`);
    const json: { rates?: Record<string, Record<string, number>> } = await res.json();

    return Object.entries(json.rates ?? {})
        .filter(([, values]) => to in values)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, values]) => ({ date, rate: values[to] }));
}
