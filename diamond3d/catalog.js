// Coordenadas relativas à imagem inteira, antes do zoom. Origem no canto superior esquerdo.
// Os pontos valem só para a cópia local indicada. Fontes e restrições em ACERVO.md.
const media = name => './diamond3d/media/' + name + '.webp';
export const facade = media('fachada');

const rooms = {
  sala: 'Sala de estar', cozinha: 'Cozinha', quarto: 'Quarto principal',
  segundo: 'Segundo quarto', banho: 'Banheiro', sacada: 'Sacada', bancada: 'Bancada',
};

function plan(id, positions) {
  return {
    src: media(id),
    original: id.endsWith('-1') ? media('plantas-hd/'+id) : null,
    render: id.endsWith('-1') ? media('plantas-render/'+id.slice(0,2)) : null,
    publishedId: id.endsWith('-2') ? 'diamond-2q-'+id.slice(0,2) : null,
    points: positions.map(([room, x, y, reference]) => ({
      name: rooms[room], x, y, src: media(reference || id + '-' + room),
      caption: reference?.startsWith('interior-')
        ? 'Vista ilustrativa da sala integrada aos demais ambientes do final ' + id.slice(0, 2) + '.'
        : reference
          ? 'Perspectiva ilustrativa do decorado. A disposição dos móveis e a orientação podem variar.'
          : 'Detalhe da planta do final ' + id.slice(0, 2) + ' · ' + (id.endsWith('-2') ? '2 quartos' : '1 quarto') + '.',
    })),
  };
}

// Só para as posições típicas do 4º ao 13º. Nunca resolver 1401 e 1402 pelo sufixo.
// A planta 02-2 está pendente. Não há substituição entre opções de quartos.
export const plans = {
  '01-1': plan('01-1', [
    ['sala', .464, .487, 'sala-frente'], ['cozinha', .680, .428], ['bancada', .607, .654, 'cozinha-frente'],
    ['quarto', .275, .375, 'quarto-frente'], ['banho', .280, .776], ['sacada', .130, .342],
  ]),
  '01-2': plan('01-2', [
    ['sala', .745, .438], ['cozinha', .520, .181], ['quarto', .315, .708, 'quarto-frente'],
    ['segundo', .301, .439], ['banho', .804, .747], ['sacada', .321, .886],
  ]),
  '02-1': plan('02-1', [
    ['sala', .664, .245, 'sala-tv'], ['cozinha', .445, .650],
    ['quarto', .227, .635, 'quarto-frente'], ['banho', .221, .213], ['sacada', .069, .687],
  ]),
  '03-1': plan('03-1', [
    ['sala', .485, .539, 'sala-central'], ['cozinha', .689, .527],
    ['quarto', .140, .467, 'quarto'], ['banho', .347, .463],
  ]),
  '03-2': plan('03-2', [
    ['sala', .476, .683], ['cozinha', .689, .526], ['quarto', .140, .467, 'quarto'],
    ['segundo', .481, .414], ['banho', .347, .463],
  ]),
  '04-1': plan('04-1', [
    ['sala', .486, .462, 'sala-bancada'], ['cozinha', .685, .474],
    ['quarto', .134, .551, 'quarto'], ['banho', .347, .539],
  ]),
  '04-2': plan('04-2', [
    ['sala', .477, .326], ['cozinha', .685, .474], ['quarto', .134, .551, 'quarto'],
    ['segundo', .483, .607], ['banho', .347, .539],
  ]),
  '05-1': plan('05-1', [
    ['sala', .479, .404, 'sala-bancada'], ['cozinha', .693, .461],
    ['quarto', .137, .554, 'quarto'], ['banho', .346, .552],
  ]),
  '05-2': plan('05-2', [
    ['sala', .478, .344], ['cozinha', .692, .462], ['quarto', .136, .563, 'quarto'],
    ['segundo', .486, .656], ['banho', .347, .552],
  ]),
  '06-1': plan('06-1', [
    ['sala', .487, .534, 'sala-central'], ['cozinha', .688, .550],
    ['quarto', .150, .458, 'quarto'], ['banho', .355, .454],
  ]),
  '06-2': plan('06-2', [
    ['sala', .484, .663], ['cozinha', .688, .549], ['quarto', .150, .458, 'quarto'],
    ['segundo', .486, .406], ['banho', .355, .454],
  ]),
  '07-1': plan('07-1', [
    ['sala', .365, .445, 'interior-07'], ['cozinha', .187, .457],
    ['quarto', .591, .399, 'quarto'], ['banho', .563, .767],
  ]),
  '07-2': plan('07-2', [
    ['sala', .774, .559], ['cozinha', .491, .854], ['quarto', .350, .180, 'quarto'],
    ['segundo', .307, .562], ['banho', .859, .141],
  ]),
  '08-1': plan('08-1', [
    ['sala', .342, .520, 'interior-08'], ['cozinha', .151, .539],
    ['quarto', .571, .600, 'quarto'], ['banho', .551, .197],
  ]),
  '08-2': plan('08-2', [
    ['sala', .219, .561], ['cozinha', .508, .852], ['quarto', .641, .178, 'quarto'],
    ['segundo', .696, .562], ['banho', .133, .143],
  ]),
};

function place(name, x, y, key, caption) {
  return { name, x, y, src: media(key), caption };
}
const roof = 'Perspectiva ilustrativa do rooftop no 14º pavimento.';
const garage = 'Perspectiva de referência das garagens. A imagem não identifica vaga ou andar específico.';
export const levels = [
  {
    name: '14º · Rooftop', src: media('rooftop'),
    points: [
      place('Piscina', .514, .578, 'piscina', roof),
      place('Deck', .401, .658, 'deck', 'Perspectiva aérea ilustrativa do deck junto à piscina.'),
      place('Sauna', .596, .531, 'sauna', roof),
      place('Espaço gourmet', .687, .428, 'gourmet', roof),
      place('Academia', .814, .239, 'academia', roof),
      place('Coworking', .628, .268, 'coworking', roof),
      place('Sala de reuniões', .546, .350, 'reuniao', roof),
      place('Espaço grill', .267, .562, 'grill', roof),
      place('Bar e convivência', .347, .452, 'bar', 'Perspectiva panorâmica ilustrativa da área social no 14º pavimento.'),
    ],
  },
  {
    name: 'Térreo', src: media('terreo'),
    points: [
      place('Hall de entrada', .248, .797, 'hall', 'Perspectiva ilustrativa do hall social no térreo.'),
      place('Entrada e loja', .532, .934, 'entrada', 'Perspectiva ilustrativa da fachada principal e da loja.'),
      place('Garagem', .497, .426, 'garagem', garage),
      place('Acesso de veículos', .274, .088, 'acesso-garagem', 'Perspectiva ilustrativa da fachada junto ao acesso de veículos.'),
    ],
  },
  {
    name: '2º · Lavanderia', src: media('segundo'),
    points: [
      place('Lavanderia', .440, .918, 'lavanderia', 'Perspectiva ilustrativa da lavanderia no 2º pavimento, ao lado da sobreloja.'),
      place('Garagem', .511, .446, 'garagem', garage),
    ],
  },
  {
    name: '3º · Garagem', src: media('terceiro'),
    points: [place('Garagem', .499, .434, 'garagem', garage)],
  },
];

export const tours = [
  {
    name: 'Apartamento decorado', url: 'https://domodiamond1.netlify.app/',
    caption: 'Explore a sala e a cozinha. O decorado é uma referência e pode diferir da planta escolhida.',
  },
  {
    name: 'Lazer no rooftop', url: 'https://domodiamond2.netlify.app/',
    caption: 'Visita virtual à área social do Diamond, com a piscina e o espaço gourmet.',
  },
];
