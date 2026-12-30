// Plain JSON for quiz content only. Audio, internal ids, teams and scores are deliberately excluded.

const FORMAT = "quizzaiolo-content";
const VERSION = 1;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function invalid(message) {
  throw new Error(`Invalid Quizzaiolo JSON: ${message}`);
}

function checkText(value, label, required = false) {
  if (typeof value !== "string" || (required && !value.trim())) {
    invalid(`${label} must be ${required ? "a non-empty" : "a"} string.`);
  }
}

function checkCategory(category, index) {
  const label = `category ${index + 1}`;
  if (!isObject(category)) invalid(`${label} must be an object.`);
  checkText(category.name, `${label} name`, true);
  if (category.type !== "trivia" && category.type !== "music") {
    invalid(`${label} type must be "trivia" or "music".`);
  }
  if (category.description !== undefined) checkText(category.description, `${label} description`);
  if (!Array.isArray(category.items)) invalid(`${label} items must be an array.`);

  category.items.forEach((item, itemIndex) => {
    const itemLabel = `${label} item ${itemIndex + 1}`;
    if (!isObject(item)) invalid(`${itemLabel} must be an object.`);
    if (category.type === "trivia") {
      checkText(item.question, `${itemLabel} question`, true);
      checkText(item.answer, `${itemLabel} answer`, true);
      return;
    }

    checkText(item.title, `${itemLabel} title`, true);
    checkText(item.artist, `${itemLabel} artist`);
    if (item.answer !== undefined) checkText(item.answer, `${itemLabel} answer`);
    checkText(item.fileName, `${itemLabel} fileName`);
    if (!Number.isFinite(item.start) || item.start < 0) {
      invalid(`${itemLabel} start must be a non-negative number.`);
    }
    if (item.end !== null && (!Number.isFinite(item.end) || item.end <= item.start)) {
      invalid(`${itemLabel} end must be null or a number after start.`);
    }
  });
}

/** Serializes categories as readable, editable JSON, without storage-specific ids or audio. */
export function packContent(categories) {
  const content = {
    format: FORMAT,
    version: VERSION,
    categories: categories.map((category) => ({
      name: category.name,
      type: category.type,
      ...(category.type === "music" && category.description ? { description: category.description } : {}),
      items: category.items.map((item) =>
        category.type === "music"
          ? {
              title: item.title,
              artist: item.artist,
              ...(item.answer ? { answer: item.answer } : {}),
              fileName: item.fileName,
              start: item.start,
              end: item.end,
            }
          : { question: item.question, answer: item.answer },
      ),
    })),
  };
  return new Blob([`${JSON.stringify(content, null, 2)}\n`], { type: "application/json" });
}

/** Reads and validates a content file. The returned categories still need fresh ids from importCategories. */
export async function unpackContent(blob) {
  const source = await blob.text();
  let content;
  try {
    content = JSON.parse(source);
  } catch {
    throw new Error("This file is not valid JSON.");
  }

  if (!isObject(content) || content.format !== FORMAT) {
    throw new Error("This is not a Quizzaiolo JSON content file.");
  }
  if (content.version !== VERSION) throw new Error("This Quizzaiolo JSON version is not supported.");
  if (!Array.isArray(content.categories)) throw new Error("This file has no categories.");
  content.categories.forEach(checkCategory);
  return content.categories;
}
