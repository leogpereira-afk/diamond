// As perspectivas do material comercial mostram o projeto, nunca a vista de uma unidade.
const entries=[
  ['aerea','Diamond em Montes Claros','Inserção aérea ilustrativa'],
  ['fachada','Fachada principal','Arquitetura'],
  ['entrada','Entrada e loja','Arquitetura'],
  ['acesso-garagem','Fachada posterior e garagem','Arquitetura'],
  ['hall','Hall de entrada','Áreas comuns'],
  ['piscina','Piscina','Rooftop'],
  ['gourmet','Espaço gourmet','Rooftop'],
  ['grill','Espaço grill','Rooftop'],
  ['bar','Bar e convivência','Rooftop'],
  ['sauna','Sauna','Rooftop'],
  ['academia','Academia','Rooftop'],
  ['coworking','Coworking','Rooftop'],
  ['reuniao','Sala de reuniões','Rooftop'],
  ['sala-central','Sala de estar','Interiores'],
  ['sala-bancada','Sala e bancada','Interiores'],
  ['quarto','Dormitório','Interiores'],
  ['sala-frente','Sala e cozinha integradas','Interiores'],
  ['sala-tv','Sala de TV','Interiores'],
  ['cozinha-frente','Cozinha integrada','Interiores'],
  ['quarto-frente','Quarto com sacada','Interiores'],
  ['lavanderia','Lavanderia','Áreas comuns'],
  ['garagem','Garagem','Áreas comuns'],
];
const media='./diamond3d/media/';
export const portfolio=entries.map(([key,name,category])=>({
  key,name,category,src:media+'hd/'+key+'.webp',thumb:media+'hd/thumb/'+key+'.webp',
  fallback:key==='aerea'?media+'hd/aerea-previa.webp':media+key+'.webp'
}));
export const highResolution=src=>portfolio.find(x=>x.fallback===src)?.src;
