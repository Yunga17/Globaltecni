// Pestañas "TikTok" y "Estadísticas": guardan un dato en el repositorio (tiktok.json / estadisticas.json)
// y muestran las visitas que cuenta GoatCounter (https://www.goatcounter.com).
import { readJson, saveJson } from './github.js?v=20261228';

const $ = (id) => document.getElementById(id);
const TIKTOK = 'tiktok.json';
const STATS = 'estadisticas.json';

/** Acepta "usuario", "@usuario" o el enlace del perfil (misma regla que index.html). '' si no es válido. */
export function tiktokUser(text) {
  const u = String(text || '').trim().replace(/^(https?:\/\/)?((www|m)\.)?tiktok\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
  return /^[\w.]{2,24}$/.test(u) ? u : '';
}

/** Acepta "codigo", "codigo.goatcounter.com" o la dirección completa. '' si no es válido. */
export function statsCode(text) {
  const c = String(text || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\.goatcounter\.com.*$/, '');
  return /^[a-z0-9][a-z0-9-]{0,48}[a-z0-9]$/.test(c) && c !== 'www' ? c : '';
}

// OJO: esta petición sale a otro servidor. Nunca debe llevar el token de GitHub.
async function visits(code, start) {
  // GoatCounter guarda sus respuestas un buen rato (y podría seguir devolviendo un 0 viejo). El dato "t" no significa
  // nada para él: solo hace distinta la dirección cada minuto, para recibir el número actual.
  const query = new URLSearchParams({ ...(start ? { start } : {}), t: Math.floor(Date.now() / 60000) });
  const url = `https://${code}.goatcounter.com/counter/TOTAL.json?${query}`;
  const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!res.ok) throw new Error(`GoatCounter respondió ${res.status}`);
  // "count" viene como texto con separador de miles ("1 234")
  const digits = String((await res.json()).count).replace(/\D/g, '');
  if (!digits) throw new Error('Respuesta inesperada de GoatCounter');
  return Number(digits);
}

export function initSite({ getCfg, notice, fail }) {
  let tiktok = null; // contenido de tiktok.json, o null si aún no se ha leído
  let stats = null; // contenido de estadisticas.json
  let turn = 0; // para ignorar respuestas viejas si se cambia de cuenta o se vuelve a pedir

  async function working(btn, text, task) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.classList.add('busy');
    btn.textContent = text;
    notice('', '');
    try {
      await task();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      fail(err);
    } finally {
      btn.disabled = false;
      btn.classList.remove('busy');
      btn.textContent = label;
    }
  }

  /* ───── TikTok ───── */
  function renderTikTok() {
    const user = tiktok && tiktokUser(tiktok.usuario);
    const shown = !!user && tiktok.visible !== false;
    $('tt-status').textContent = !tiktok
      ? 'Cargando…'
      : shown
        ? `Se está mostrando la cuenta @${user}.`
        : user
          ? `Oculta. La cuenta guardada es @${user}.`
          : 'Oculta: todavía no hay una cuenta guardada.';
    $('tt-fields').hidden = !tiktok;
    $('tt-hide').hidden = !shown;
  }

  async function openTikTok() {
    const mine = ++turn;
    renderTikTok();
    try {
      const data = await readJson(getCfg(), TIKTOK);
      if (mine !== turn) return;
      tiktok = data;
      $('f-tiktok').value = tiktokUser(data.usuario);
      renderTikTok();
    } catch (err) {
      if (mine !== turn) return;
      if (!tiktok) $('tt-status').textContent = 'No se pudo cargar. Vuelve a tocar TikTok para reintentar.';
      fail(err);
    }
  }

  $('tt-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const usuario = tiktokUser($('f-tiktok').value);
    if (!usuario) return notice('err', 'Escribe el nombre de usuario de TikTok, por ejemplo @globaltecni, o pega el enlace del perfil.');
    working($('tt-save'), 'Guardando…', async () => {
      const next = { usuario, visible: true };
      await saveJson(getCfg(), TIKTOK, next, 'Mostrar la sección de TikTok');
      tiktok = next;
      $('f-tiktok').value = usuario;
      renderTikTok();
      notice('ok', `Listo. Los videos de @${usuario} aparecerán en la página en 2 o 3 minutos.`);
    });
  });

  $('tt-hide').addEventListener('click', () => {
    working($('tt-hide'), 'Ocultando…', async () => {
      const next = { usuario: tiktokUser(tiktok.usuario), visible: false };
      await saveJson(getCfg(), TIKTOK, next, 'Ocultar la sección de TikTok');
      tiktok = next;
      renderTikTok();
      notice('ok', 'Listo. La sección de TikTok dejará de verse en 2 o 3 minutos.');
    });
  });

  /* ───── Estadísticas ───── */
  const PERIODS = [['st-week', 'week'], ['st-month', 'month'], ['st-year', 'year'], ['st-total', '']];

  function renderStats() {
    const code = stats && statsCode(stats.codigo);
    $('st-numbers').hidden = !code;
    // Con el código ya puesto, el cliente solo ve los números
    $('st-setup').hidden = !stats || !!code;
    $('st-setup').open = !!stats && !code;
    $('st-status').hidden = false;
    $('st-status').textContent = stats ? 'Todavía no se están contando las visitas. Sigue estos pasos una sola vez:' : 'Cargando…';
    if (code) $('st-status').hidden = true;
  }

  async function loadNumbers(mine) {
    const code = statsCode(stats.codigo);
    if (!code) return;
    for (const [id] of PERIODS) $(id).textContent = '…';
    $('st-error').hidden = true;
    try {
      const values = await Promise.all(PERIODS.map(([, start]) => visits(code, start)));
      if (mine !== turn) return;
      PERIODS.forEach(([id], i) => { $(id).textContent = values[i].toLocaleString('es-EC'); });
    } catch {
      if (mine !== turn) return;
      for (const [id] of PERIODS) $(id).textContent = '—';
      // Causas posibles para quien administra (ver ADMIN.md): sin la casilla activada (o con un código que no existe) el navegador solo informa "error de red"
      $('st-error').textContent = navigator.onLine === false
        ? 'Sin conexión a internet. Revisa tu señal e inténtalo otra vez.'
        : `No se pudieron leer las visitas de "${code}". Inténtalo más tarde. Si sigue igual, avisa a quien administra la página.`;
      $('st-error').hidden = false;
    }
  }

  async function openStats() {
    const mine = ++turn;
    renderStats();
    try {
      const data = await readJson(getCfg(), STATS);
      if (mine !== turn) return;
      stats = data;
      $('f-stats').value = statsCode(data.codigo);
      renderStats();
      await loadNumbers(mine);
    } catch (err) {
      if (mine !== turn) return;
      if (!stats) $('st-status').textContent = 'No se pudo cargar. Vuelve a tocar Estadísticas para reintentar.';
      fail(err);
    }
  }

  $('st-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const codigo = statsCode($('f-stats').value);
    if (!codigo) return notice('err', 'Escribe el código que elegiste en GoatCounter, por ejemplo globaltecni.');
    working($('st-save'), 'Guardando…', async () => {
      const next = { codigo };
      await saveJson(getCfg(), STATS, next, 'Configurar el contador de visitas');
      stats = next;
      $('f-stats').value = codigo;
      renderStats();
      notice('ok', 'Listo. Las visitas se empezarán a contar en 2 o 3 minutos.');
      loadNumbers(++turn);
    });
  });

  return {
    open(mode) {
      if (mode === 'tiktok') openTikTok();
      if (mode === 'stats') openStats();
    },
    reset() {
      turn++;
      tiktok = null;
      stats = null;
      $('f-tiktok').value = '';
      $('f-stats').value = '';
    },
  };
}
