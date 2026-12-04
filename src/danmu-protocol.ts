export const commentLimit = 100;
export const commentInterval = 1000;
export type DanmuReport = { type: 'danmu'; text: string } | { type: 'danmu-toggle'; enabled: boolean };

export function commentText(value: unknown): string {
  if (typeof value !== 'string' || value.length > commentLimit) return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}
