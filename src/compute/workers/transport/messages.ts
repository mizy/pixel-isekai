// Private wire records. Only the result of each transfer is passed across the worker boundary.
export function request(id: number, kernel: string, input: ArrayBuffer) {
  return { id, kernel, input };
}
export function success(id: number, output: ArrayBuffer) {
  return { id, output };
}
export function failure(id: number, error: string) {
  return { id, error };
}
