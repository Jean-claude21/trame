export { csvOf } from '@trame/contracts';

/** Hands a text to the person as a file. */
export const saveText = (name: string, mime: string, text: string) =>
  saveFile(name, new Blob([text], { type: `${mime};charset=utf-8` }));
export function saveFile(name: string, file: Blob): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
