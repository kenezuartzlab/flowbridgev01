/** Complete, ordered reward reads. Never return partial financial evidence. */
export async function completeRewardRead<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const page = await fetchPage(from, from + 999);
    if (page.error || !page.data) throw new Error('Complete reward evidence unavailable');
    rows.push(...page.data);
    if (page.data.length < 1000) return rows;
  }
  throw new Error('Reward evidence exceeds safe read bound');
}