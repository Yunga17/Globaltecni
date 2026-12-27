// Temáticas de temporada para la página principal y /admin/. Cambian solas cada año, según la fecha de Ecuador:
//   1 al 28 de diciembre          -> navidad
//   29 de diciembre al 6 de enero -> anio (Año Nuevo)
// Para verlas en cualquier fecha: agregar ?tema=navidad, ?tema=anio o ?tema=normal a la dirección.
(function () {
  var script = document.currentScript;
  var hoy = {};
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/Guayaquil', year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(new Date())
    .forEach(function (p) { hoy[p.type] = Number(p.value); });

  var tema = '';
  if (hoy.month === 12) tema = hoy.day <= 28 ? 'navidad' : 'anio';
  else if (hoy.month === 1 && hoy.day <= 6) tema = 'anio';
  var pedido = new URLSearchParams(location.search).get('tema');
  if (pedido) tema = pedido === 'navidad' || pedido === 'anio' ? pedido : '';
  if (!tema) return;

  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.setAttribute('blocking', 'render'); // evita que se vea un instante sin el tema
  css.href = new URL(tema + '/' + script.dataset.estilo + '.css?v=20261227', script.src).href;
  document.head.appendChild(css);

  document.addEventListener('DOMContentLoaded', function () {
    var saludo = document.getElementById('saludo');
    if (!saludo) return;
    saludo.classList.add('saludo');
    if (tema === 'navidad') {
      saludo.textContent = '🎄 Felices fiestas les desea Global Tecni';
      return;
    }
    // En diciembre se saluda por el año que viene
    saludo.textContent = '🎆 ¡Feliz Año Nuevo ' + (hoy.month === 1 ? hoy.year : hoy.year + 1) + '!';
    var fuegos = document.createElement('div');
    fuegos.className = 'fuegos';
    fuegos.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) fuegos.appendChild(document.createElement('i'));
    document.getElementById('inicio').appendChild(fuegos);
  });
})();
