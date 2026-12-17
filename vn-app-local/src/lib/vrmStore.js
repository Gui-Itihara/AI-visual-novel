// Arquivos .vrm têm vários MB e não cabem no localStorage (~5 MB),
// por isso ficam no IndexedDB do navegador.
const DB_NAME = "vn_local_files";
const STORE = "vrm";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export async function saveVrm(file) {
  const id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await run("readwrite", (s) => s.put(file, id));
  return id;
}

export const getVrm = (id) => run("readonly", (s) => s.get(id));
export const deleteVrm = (id) => run("readwrite", (s) => s.delete(id));
