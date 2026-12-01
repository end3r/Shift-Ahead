// Level themes live one per file in this folder and are loaded lazily, so a broken theme never takes down the others.
const loaders = import.meta.glob(['./*.js', '!./index.js']);

export const THEME_MODS = {};

export const loadTheme = (name) => {
  if (THEME_MODS[name]) return Promise.resolve(THEME_MODS[name]);
  const load = loaders[`./${name}.js`];
  if (!load) return Promise.resolve(null);
  return load()
    .then((m) => { THEME_MODS[name] = m.default; return m.default; })
    .catch((e) => { console.error(`Theme "${name}" failed to load`, e); return null; });
};

export const loadAllThemes = () => Promise.allSettled(Object.keys(loaders).map((k) => loadTheme(k.slice(2, -3))));
