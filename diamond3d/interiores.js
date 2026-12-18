// Perspectivas ilustrativas da configuração de 1 quarto, pavimentos 4 a 13.
// O chamador deve validar a unidade e os quartos antes de consultar o final.
// As imagens só são solicitadas quando o usuário abre a perspectiva.
function interior(final, width = 1536, height = 1024) {
  return Object.freeze({
    src: new URL('./media/interiores/' + final + '.webp', import.meta.url).href,
    title: 'Perspectiva do tipo ' + final + ' · 1 quarto',
    width, height,
  });
}

export const perspectivas = Object.freeze({
  '01': interior('01', 1422, 1106),
  '02': interior('02'),
  '03': interior('03'),
  '04': interior('04'),
  '05': interior('05'),
  '06': interior('06'),
  '07': interior('07'),
  '08': interior('08'),
});
