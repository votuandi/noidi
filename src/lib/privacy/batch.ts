const BATCH_SIZE = 10;

/** Chạy `fn` theo lô nhỏ để không mở quá nhiều kết nối tới kho file; trả kết quả từng phần tử, không throw. */
export async function settleInBatches<T, R>(
  items: readonly T[],
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    results.push(...(await Promise.allSettled(items.slice(i, i + BATCH_SIZE).map(fn))));
  }
  return results;
}
