// A printed name and the same query without middle dots should identify one person.
export function fold(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s·・.「」“”]/gu, '');
}
