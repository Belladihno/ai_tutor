export const DEFAULT_CHUNK_WORDS = 1000;

export const normalizeContentText = (value: string): string =>
  value.replace(/\s+/g, ' ').trim();

export const chunkText = (
  text: string,
  chunkWords = DEFAULT_CHUNK_WORDS,
): string[] => {
  if (chunkWords <= 0) {
    return [];
  }

  const words = text.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return [];
  }

  const chunks: string[] = [];

  for (let index = 0; index < words.length; index += chunkWords) {
    const slice = words.slice(index, index + chunkWords);
    chunks.push(slice.join(' '));
  }

  return chunks;
};
