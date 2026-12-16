// Saves everything in this browser (IndexedDB): the state as one record, and each audio file as its own.

const opening = new Promise((resolve, reject) => {
  const request = indexedDB.open("quizzaiolo", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("state");
    request.result.createObjectStore("files");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function run(store, mode, action) {
  const db = await opening;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const loadState = () => run("state", "readonly", (store) => store.get("current"));
export const saveState = (state) => run("state", "readwrite", (store) => store.put(state, "current"));

export const getFile = (id) => run("files", "readonly", (store) => store.get(id));
export const putFile = (id, blob) => run("files", "readwrite", (store) => store.put(blob, id));
export const deleteFile = (id) => run("files", "readwrite", (store) => store.delete(id));
