function dish(id, priceCents, en, ru, hy) {
  return { id, priceCents, included: '', ...en, translations: { ru, hy } }
}

const categories = {
  Mains: [
    dish('khorovats', 2500, {
      name: 'Armenian Beef Khorovats',
      description: 'Armenian-style beef shish kebab grilled over charcoal.',
      included: 'Beef',
      image: '/assets/khorovats.webp',
    }, {
      name: 'Шашлык из говядины',
      description: 'Армянский шашлык из говядины, приготовленный на углях.',
      included: 'Говядина',
    }, {
      name: 'Տավարի խորոված',
      description: 'Հայկական տավարի խորոված՝ պատրաստված ածուխի վրա։',
      included: 'Տավարի միս',
    }),
    dish('pork-shish-kebab', 2200, {
      name: 'Pork Shish Kebab',
      description: 'Pork skewers grilled over charcoal.',
      included: 'Pork',
    }, {
      name: 'Шашлык из свинины',
      description: 'Кусочки свинины, приготовленные на углях.',
      included: 'Свинина',
    }, {
      name: 'Խոզի խորոված',
      description: 'Խոզի մսի կտորներ՝ խորոված ածուխի վրա։',
      included: 'Խոզի միս',
    }),
    dish('lamb-shish-kebab', 2900, {
      name: 'Lamb Shish Kebab',
      description: 'Lamb skewers grilled over charcoal.',
      included: 'Lamb',
    }, {
      name: 'Шашлык из баранины',
      description: 'Кусочки баранины, приготовленные на углях.',
      included: 'Баранина',
    }, {
      name: 'Գառան խորոված',
      description: 'Գառան մսի կտորներ՝ խորոված ածուխի վրա։',
      included: 'Գառան միս',
    }),
    dish('chicken-shish-kebab', 2000, {
      name: 'Chicken Shish Kebab',
      description: 'Chicken skewers grilled over charcoal.',
      included: 'Chicken',
    }, {
      name: 'Шашлык из курицы',
      description: 'Кусочки курицы, приготовленные на углях.',
      included: 'Курица',
    }, {
      name: 'Հավի խորոված',
      description: 'Հավի մսի կտորներ՝ խորոված ածուխի վրա։',
      included: 'Հավի միս',
    }),
    dish('lula-kebab', 2200, {
      name: 'Lula Kebab',
      description: 'Ground meat shaped onto skewers and grilled over charcoal.',
      included: 'Ground meat',
    }, {
      name: 'Люля-кебаб',
      description: 'Мясной фарш на шампурах, приготовленный на углях.',
      included: 'Мясной фарш',
    }, {
      name: 'Լյուլյա քյաբաբ',
      description: 'Աղացած միս՝ շամփուրի վրա ձևավորված և ածուխի վրա խորոված։',
      included: 'Աղացած միս',
    }),
    dish('salmon', 2800, {
      name: 'Charcoal-Grilled Salmon',
      description: 'Salmon grilled over charcoal for a gentle smoky finish.',
      included: 'Salmon',
    }, {
      name: 'Лосось на углях',
      description: 'Лосось на углях с лёгким ароматом дыма.',
      included: 'Лосось',
    }, {
      name: 'Սաղմոն՝ ածուխի վրա',
      description: 'Ածուխի վրա խորոված սաղմոն՝ թեթև ծխաբույրով։',
      included: 'Սաղմոն',
    }),
    dish('sturgeon', 3400, {
      name: 'Charcoal-Grilled Sturgeon',
      description: 'Tender sturgeon grilled over charcoal.',
      included: 'Sturgeon',
    }, {
      name: 'Осётр на углях',
      description: 'Нежный осётр, приготовленный на углях.',
      included: 'Осётр',
    }, {
      name: 'Թառափ՝ ածուխի վրա',
      description: 'Ածուխի վրա խորոված նուրբ թառափ։',
      included: 'Թառափ',
    }),
    dish('tolma', 1800, {
      name: 'Grape Leaf Tolma',
      description: 'Hand-rolled grape leaves with a savory filling.',
      included: 'Grape leaves and savory filling',
      image: '/assets/tolma.webp',
    }, {
      name: 'Толма в виноградных листьях',
      description: 'Виноградные листья с несладкой начинкой, свёрнутые вручную.',
      included: 'Виноградные листья и начинка',
    }, {
      name: 'Խաղողի տերևով տոլմա',
      description: 'Ձեռքով փաթաթված խաղողի տերևներ՝ համեղ միջուկով։',
      included: 'Խաղողի տերևներ և միջուկ',
    }),
    dish('ishli-kufta', 1900, {
      name: 'Ishli Kufta',
      description: 'Traditional Armenian kufta with a savory meat filling.',
      included: 'Meat filling',
    }, {
      name: 'Ишли-кюфта',
      description: 'Армянская кюфта с мясной начинкой.',
      included: 'Мясная начинка',
    }, {
      name: 'Իշլի քյուֆթա',
      description: 'Հայկական քյուֆթա՝ մսի միջուկով։',
      included: 'Մսի միջուկ',
    }),
    dish('khashlama', 2600, {
      name: 'Armenian Khashlama',
      description: 'An Armenian dish of meat cooked slowly until tender.',
      included: 'Slow-cooked meat',
    }, {
      name: 'Армянская хашлама',
      description: 'Армянское блюдо из мяса, томлённого до мягкости.',
      included: 'Томлёное мясо',
    }, {
      name: 'Հայկական խաշլամա',
      description: 'Հայկական ուտեստ՝ դանդաղ եփված նուրբ մսով։',
      included: 'Դանդաղ եփված միս',
    }),
    dish('ghapama', 2200, {
      name: 'Ghapama',
      description: 'Traditional Armenian stuffed pumpkin, baked whole.',
      included: 'Stuffed pumpkin',
    }, {
      name: 'Гапама',
      description: 'Армянская тыква с начинкой, запечённая целиком.',
      included: 'Тыква с начинкой',
    }, {
      name: 'Ղափամա',
      description: 'Ամբողջական դդում՝ լցոնված և ջեռոցում թխված։',
      included: 'Լցոնված դդում',
    }),
  ],
  'Bakery & Desserts': [
    dish('gata', 1000, {
      name: 'Armenian Gata',
      description: 'Golden Armenian pastry with a delicate sweet filling.',
      image: '/assets/gata.webp',
    }, {
      name: 'Армянская гата',
      description: 'Румяная армянская выпечка с нежной сладкой начинкой.',
    }, {
      name: 'Հայկական գաթա',
      description: 'Ոսկեգույն հայկական թխվածք՝ նուրբ ու քաղցր խորիզով։',
    }),
    dish('pastry-rolls', 900, {
      name: 'Armenian Pastry Rolls',
      description: 'Delicate Armenian pastry rolls known as sigaretki.',
    }, {
      name: 'Печенье «Сигаретки»',
      description: 'Нежная армянская выпечка в форме тонких трубочек.',
    }, {
      name: '«Սիգարետ» թխվածքաբլիթներ',
      description: 'Նուրբ հայկական թխվածքաբլիթներ՝ բարակ գլանիկների տեսքով։',
    }),
    dish('berry-pie', 2000, {
      name: 'Berry Pie',
      description: 'Golden pastry with a berry filling.',
      included: 'Berry filling',
    }, {
      name: 'Ягодный пирог',
      description: 'Румяный пирог с ягодной начинкой.',
      included: 'Ягодная начинка',
    }, {
      name: 'Հատապտղով կարկանդակ',
      description: 'Ոսկեգույն կարկանդակ՝ հատապտղի միջուկով։',
      included: 'Հատապտղի միջուկ',
    }),
    dish('lemon-pie', 1800, {
      name: 'Lemon Pie',
      description: 'Golden pastry with a bright lemon filling.',
      included: 'Lemon filling',
    }, {
      name: 'Лимонный пирог',
      description: 'Румяный пирог с лимонной начинкой.',
      included: 'Лимонная начинка',
    }, {
      name: 'Կիտրոնով կարկանդակ',
      description: 'Ոսկեգույն կարկանդակ՝ կիտրոնի միջուկով։',
      included: 'Կիտրոնի միջուկ',
    }),
    dish('apple-pie', 1800, {
      name: 'Apple Pie',
      description: 'Golden pastry baked with an apple filling.',
      included: 'Apple filling',
    }, {
      name: 'Яблочный пирог',
      description: 'Румяный пирог с яблочной начинкой.',
      included: 'Яблочная начинка',
    }, {
      name: 'Խնձորով կարկանդակ',
      description: 'Ոսկեգույն կարկանդակ՝ խնձորի միջուկով։',
      included: 'Խնձորի միջուկ',
    }),
    dish('cheese-khachapuri', 1500, {
      name: 'Cheese Khachapuri',
      description: 'Golden khachapuri with a cheese filling.',
      included: 'Cheese filling',
    }, {
      name: 'Хачапури с сыром',
      description: 'Румяное хачапури с сырной начинкой.',
      included: 'Сырная начинка',
    }, {
      name: 'Պանրով խաչապուրի',
      description: 'Ոսկեգույն խաչապուրի՝ պանրի միջուկով։',
      included: 'Պանրի միջուկ',
    }),
    dish('meat-khachapuri', 1700, {
      name: 'Meat Khachapuri',
      description: 'Golden khachapuri with a savory meat filling.',
      included: 'Meat filling',
    }, {
      name: 'Хачапури с мясом',
      description: 'Румяное хачапури с мясной начинкой.',
      included: 'Мясная начинка',
    }, {
      name: 'Մսով խաչապուրի',
      description: 'Ոսկեգույն խաչապուրի՝ մսի միջուկով։',
      included: 'Մսի միջուկ',
    }),
    dish('potato-piroshki', 500, {
      name: 'Potato Piroshki',
      description: 'Homemade piroshki with a potato filling.',
      included: 'Potato filling',
    }, {
      name: 'Пирожки с картофелем',
      description: 'Домашние пирожки с картофельной начинкой.',
      included: 'Картофельная начинка',
    }, {
      name: 'Կարտոֆիլով պիրոշկի',
      description: 'Տնական պիրոշկի՝ կարտոֆիլի միջուկով։',
      included: 'Կարտոֆիլի միջուկ',
    }),
    dish('meat-piroshki', 600, {
      name: 'Meat Piroshki',
      description: 'Homemade piroshki with a savory meat filling.',
      included: 'Meat filling',
    }, {
      name: 'Пирожки с мясом',
      description: 'Домашние пирожки с мясной начинкой.',
      included: 'Мясная начинка',
    }, {
      name: 'Մսով պիրոշկի',
      description: 'Տնական պիրոշկի՝ մսի միջուկով։',
      included: 'Մսի միջուկ',
    }),
  ],
  Breads: [
    dish('homemade-bread', 600, {
      name: 'Fresh Homemade Bread',
      description: 'Freshly baked homemade bread with a golden crust.',
    }, {
      name: 'Свежий домашний хлеб',
      description: 'Свежеиспечённый домашний хлеб с румяной корочкой.',
    }, {
      name: 'Թարմ տնական հաց',
      description: 'Թարմ թխված տնական հաց՝ ոսկեգույն կեղևով։',
    }),
  ],
  Sides: [
    dish('meat-salad', 1200, {
      name: 'Meat Salad',
      description: 'A savory salad with meat, made in our home kitchen.',
      included: 'Meat',
    }, {
      name: 'Мясной салат',
      description: 'Домашний салат с мясом.',
      included: 'Мясо',
    }, {
      name: 'Մսով աղցան',
      description: 'Տնական աղցան՝ մսով։',
      included: 'Միս',
    }),
    dish('stolichny-salad', 1100, {
      name: 'Stolichny Salad',
      description: 'A classic Stolichny-style salad made for sharing.',
    }, {
      name: 'Салат «Столичный»',
      description: 'Классический домашний салат «Столичный».',
    }, {
      name: '«Ստոլիչնի» աղցան',
      description: 'Դասական «Ստոլիչնի» աղցան՝ պատրաստված տանը։',
    }),
    dish('beet-meat-salad', 1200, {
      name: 'Beet & Meat Salad',
      description: 'Beets and meat in a colorful homemade salad.',
      included: 'Beets and meat',
    }, {
      name: 'Салат со свёклой и мясом',
      description: 'Яркий домашний салат со свёклой и мясом.',
      included: 'Свёкла и мясо',
    }, {
      name: 'Բազուկով և մսով աղցան',
      description: 'Վառ գույնով տնական աղցան՝ բազուկով և մսով։',
      included: 'Բազուկ և միս',
    }),
    dish('vegetable-salad', 900, {
      name: 'Vegetable Salad',
      description: 'A crisp salad made with fresh vegetables.',
      included: 'Fresh vegetables',
    }, {
      name: 'Овощной салат',
      description: 'Салат из свежих хрустящих овощей.',
      included: 'Свежие овощи',
    }, {
      name: 'Բանջարեղենային աղցան',
      description: 'Աղցան՝ պատրաստված թարմ, խրթխրթան բանջարեղենից։',
      included: 'Թարմ բանջարեղեն',
    }),
    dish('salad', 900, {
      name: 'Pomegranate & Herb Salad',
      description: 'Fresh herbs and pomegranate in a colorful homemade salad.',
      included: 'Pomegranate and herbs',
      image: '/assets/salad.webp',
    }, {
      name: 'Салат с гранатом и зеленью',
      description: 'Яркий домашний салат со свежей зеленью и зёрнами граната.',
      included: 'Гранат и зелень',
    }, {
      name: 'Նռով և կանաչիներով աղցան',
      description: 'Վառ գույնով տնական աղցան՝ թարմ կանաչիներով և նռան հատիկներով։',
      included: 'Նուռ և կանաչիներ',
    }),
  ],
  'Ready to Cook': [
    dish('ready-ishli-kufta', 1600, {
      name: 'Ishli Kufta (Ready to Cook)',
      description: 'Traditional Armenian stuffed kufta, shaped and ready to cook at home.',
    }, {
      name: 'Ишли-кюфта (полуфабрикат)',
      description: 'Традиционная армянская кюфта с начинкой, сформованная для приготовления дома.',
    }, {
      name: 'Իշլի քյուֆթա (եփելու համար)',
      description: 'Միջուկով հայկական քյուֆթա՝ ձևավորված ու պատրաստ տանը եփելու համար։',
    }),
    dish('pelmeni', 1500, {
      name: 'Pelmeni',
      description: 'Classic filled dumplings, ready to cook at home.',
    }, {
      name: 'Пельмени',
      description: 'Классические пельмени для домашнего приготовления.',
    }, {
      name: 'Պելմենի',
      description: 'Դասական պելմենի՝ տանը եփելու համար։',
    }),
    dish('khinkali', 1800, {
      name: 'Khinkali',
      description: 'Georgian-style pleated dumplings, ready to cook at home.',
    }, {
      name: 'Хинкали',
      description: 'Грузинские хинкали с традиционными складками, готовые к варке.',
    }, {
      name: 'Խինկալի',
      description: 'Վրացական ծալքավոր խինկալի՝ պատրաստ տանը եփելու համար։',
    }),
    dish('pasuts-tolma', 1600, {
      name: 'Pasuts Tolma',
      description: 'Traditional Armenian plant-based tolma rolls with a legume filling.',
      included: 'Legume filling',
    }, {
      name: 'Пасуц-толма',
      description: 'Традиционная армянская постная толма с начинкой из бобовых.',
      included: 'Начинка из бобовых',
    }, {
      name: 'Պասուց տոլմա',
      description: 'Ավանդական հայկական պասուց տոլմա՝ ընդեղենի միջուկով։',
      included: 'Ընդեղենի միջուկ',
    }),
    dish('chicken-kyiv-cutlets', 1800, {
      name: 'Chicken Kyiv Cutlets',
      description: 'Chicken cutlets in the Kyiv style, ready to cook at home.',
      included: 'Chicken',
    }, {
      name: 'Котлеты по-киевски',
      description: 'Куриные котлеты по-киевски для приготовления дома.',
      included: 'Курица',
    }, {
      name: 'Կիևյան կոտլետներ',
      description: 'Հավի կիևյան կոտլետներ՝ տանը պատրաստելու համար։',
      included: 'Հավի միս',
    }),
    dish('blinchiki', 1400, {
      name: 'Blinchiki',
      description: 'Thin rolled crêpes prepared for cooking at home.',
    }, {
      name: 'Блинчики',
      description: 'Тонкие свёрнутые блинчики для приготовления дома.',
    }, {
      name: 'Նրբաբլիթներ (բլինչիկներ)',
      description: 'Բարակ փաթաթված նրբաբլիթներ՝ տանը պատրաստելու համար։',
    }),
    dish('tatar-boraki', 1400, {
      name: 'Tatar Boraki',
      description: 'Wide pieces of dough for the traditional Armenian dish, ready to cook at home.',
    }, {
      name: 'Татар-бораки',
      description: 'Широкие кусочки теста для традиционного армянского блюда, готовые к варке.',
    }, {
      name: 'Թաթարի բորակի',
      description: 'Խմորի լայն կտորներ՝ հայկական ավանդական ուտեստը տանը պատրաստելու համար։',
    }),
  ],
}

export const STARTER_MENU = Object.entries(categories)
  .flatMap(([category, dishes]) => dishes.map((item) => ({ ...item, category })))
  .map((item, index) => ({
    ...item,
    image: item.image || `/assets/menu/${item.id}.webp`,
    pricePending: false,
    available: true,
    featured: index === 0,
    sortOrder: index + 1,
  }))
