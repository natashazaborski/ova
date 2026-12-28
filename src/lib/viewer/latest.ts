/** Runs async work and ignores any result that has been overtaken. */
export function createLatest() {
  let current = 0;
  return {
    async run<T>(work: () => Promise<T>, done: (value: T) => void, fail: (error: unknown) => void) {
      const ticket = ++current;
      try {
        const value = await work();
        if (ticket === current) done(value);
      } catch (error) {
        if (ticket === current) fail(error);
      }
    },
    cancel: () => void current++,
  };
}
