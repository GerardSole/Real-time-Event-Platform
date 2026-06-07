let count = 0;

export const connectionStore = {
  increment(): void {
    count++;
  },
  decrement(): void {
    count = Math.max(0, count - 1);
  },
  get(): number {
    return count;
  },
  reset(): void {
    count = 0;
  },
};
