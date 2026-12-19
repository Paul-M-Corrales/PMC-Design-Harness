// Allow-list of environment variables passed to child processes.
const PERMITIDAS = new Set(['PATH', 'PATHEXT', 'HOME', 'USER', 'LOGNAME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'LOCALAPPDATA', 'APPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432',
  'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS', 'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'TZ', 'FONTCONFIG_PATH', 'FONTCONFIG_FILE',
  'PMCD_FFMPEG', 'PMCD_CHROME', 'PMCD_SALIDA', 'PMCD_BANCO', 'PMCD_ROOT', 'PMCD_SONIDO_EXP']);

export const entornoDeRender = (env = process.env, extra = {}) => ({ ...Object.fromEntries(Object.entries(env).filter(([k]) => PERMITIDAS.has(k.toUpperCase()))), ...extra });
