// The .quizzaiolo export file: every category and its audio in one file.
//
// Layout: "QUIZZ001", the length of the JSON as a 32-bit little-endian number, the JSON, then the
// audio files one after the other. The JSON is { categories, files: [{ id, type, size }] }.
// Audio is only ever sliced, never read into memory, so large quizzes are fine.

const MAGIC = "QUIZZ001";
const HEAD = MAGIC.length + 4;

/** files: [{ id, blob }] */
export function pack(categories, files) {
  const json = new TextEncoder().encode(
    JSON.stringify({ categories, files: files.map(({ id, blob }) => ({ id, type: blob.type, size: blob.size })) }),
  );
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.length, true);
  return new Blob([MAGIC, length.buffer, json, ...files.map((file) => file.blob)]);
}

export async function unpack(blob) {
  const head = await blob.slice(0, HEAD).arrayBuffer();
  if (head.byteLength < HEAD || new TextDecoder().decode(head.slice(0, MAGIC.length)) !== MAGIC) {
    throw new Error("This is not a Quizzaiolo file.");
  }
  let offset = HEAD + new DataView(head).getUint32(MAGIC.length, true);
  const { categories, files } = JSON.parse(await blob.slice(HEAD, offset).text());
  const unpacked = files.map(({ id, type, size }) => {
    const part = blob.slice(offset, offset + size, type);
    if (part.size !== size) throw new Error("This file is incomplete.");
    offset += size;
    return { id, blob: part };
  });
  return { categories, files: unpacked };
}
