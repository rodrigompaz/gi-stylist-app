// Datos reales: Firebase (Authentication + Firestore).
// Las fotos van reducidas dentro de cada prenda, así no hace falta Cloud Storage.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider,
  linkWithPopup, signInWithCredential, signOut,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, collection,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export function createStore({ config, onUser, onItems, onError }) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // La copia local evita volver a descargar las fotos en cada visita.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  let stopItems = () => {};
  let items = [];

  const wardrobe = () => collection(db, "users", auth.currentUser.uid, "wardrobe");
  const profileRef = () => doc(db, "users", auth.currentUser.uid, "settings", "profile");

  // Sin conexión, Firestore guarda en local y sincroniza después: no hay que esperar al servidor.
  const settle = (write) => {
    if (navigator.onLine) return write;
    write.catch(onError);
  };

  const post = async (path, body) => {
    const response = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
      },
      body: JSON.stringify(body),
    });
    if (response.ok) return response;
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "La IA no responde. Prueba en un rato.");
  };

  const publishUser = () =>
    onUser({
      anonymous: auth.currentUser.isAnonymous,
      email: auth.currentUser.email,
      // Al enlazar Google a un usuario anónimo, el nombre solo queda en los datos del proveedor.
      name: auth.currentUser.displayName || auth.currentUser.providerData.find((p) => p.displayName)?.displayName,
    });

  onAuthStateChanged(auth, (user) => {
    stopItems();
    items = [];
    if (!user) {
      signInAnonymously(auth).catch(onError);
      return;
    }
    publishUser();
    stopItems = onSnapshot(
      wardrobe(),
      (snap) => {
        items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        onItems(items);
      },
      onError,
    );
  });

  return {
    async save(data, photo, existing) {
      const image = photo ? { imageUrl: await toDataUrl(photo) } : {};
      await settle(
        existing
          ? updateDoc(doc(wardrobe(), existing.id), { ...data, ...image })
          : addDoc(wardrobe(), { imageUrl: null, ...data, ...image, addedAt: new Date().toISOString() }),
      );
    },
    async remove(item) {
      await settle(deleteDoc(doc(wardrobe(), item.id)));
    },

    async getProfile() {
      return (await getDoc(profileRef())).data()?.about ?? "";
    },
    async setProfile(about) {
      await settle(setDoc(profileRef(), { about }));
    },

    /** Pasa el armario de este dispositivo a una cuenta de Google. */
    async linkGoogle() {
      try {
        await linkWithPopup(auth.currentUser, new GoogleAuthProvider());
        publishUser();
        onItems(items);
      } catch (e) {
        const credential =
          e.code === "auth/credential-already-in-use" && GoogleAuthProvider.credentialFromError(e);
        if (!credential) throw e;
        // La cuenta ya tenía armario: se entra en ella y se copian las prendas de aquí.
        const local = items;
        await signInWithCredential(auth, credential);
        await Promise.all(local.map(({ id, ...data }) => addDoc(wardrobe(), data)));
      }
    },
    signOut: () => signOut(auth),

    suggest: async (body) => (await post("/api/generate", body)).json(),
    recognize: async (body) => (await post("/api/recognize", body)).json(),
    /** Foto de producto enlazada en un email: el navegador no puede leerla directamente. */
    fetchImage: async (url) => (await post("/api/image", { url })).blob(),
  };
}
