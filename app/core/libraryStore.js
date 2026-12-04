// Implements: FR-LIB-03
// Raw Library file blobs in IndexedDB (database compass_library_blobs).
// Metadata itself stays in app state; this module only stores the files.

const DB_NAME = 'compass_library_blobs';
const STORE_NAME = 'blobs';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const request = action(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putBlob(id, blob) {
  const db = await openDatabase();
  try {
    await run(db, 'readwrite', (store) => store.put({ id, blob }));
  } finally {
    db.close();
  }
}

export async function getBlob(id) {
  const db = await openDatabase();
  try {
    return await run(db, 'readonly', (store) => store.get(id));
  } finally {
    db.close();
  }
}

export async function deleteBlob(id) {
  const db = await openDatabase();
  try {
    await run(db, 'readwrite', (store) => store.delete(id));
  } finally {
    db.close();
  }
}

export async function hasBlob(id) {
  const db = await openDatabase();
  try {
    return Boolean(await run(db, 'readonly', (store) => store.get(id)));
  } finally {
    db.close();
  }
}
