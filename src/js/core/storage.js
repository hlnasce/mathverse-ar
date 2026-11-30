// Armazenamento local seguro. Nada sai do dispositivo.
const PREFIX = 'mathverse.v1.';

export const storage = {
  get(key, fallback) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false; // modo privado ou cota excedida: o app continua funcionando
    }
  },
};