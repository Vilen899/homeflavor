-- Add the seven Ready to Cook dishes without replacing existing menu edits.
INSERT INTO menu_items (
  id, name, category, price_cents, description, included,
  image, available, featured, sort_order, price_pending, translations
) VALUES
  ('ready-ishli-kufta', 'Ishli Kufta (Ready to Cook)', 'Ready to Cook', 0,
    'Traditional Armenian stuffed kufta, shaped and ready to cook at home.', '',
    '/assets/menu/ready-ishli-kufta.webp', 1, 0, 27, 1,
    '{"ru":{"name":"Ишли-кюфта (полуфабрикат)","description":"Традиционная армянская кюфта с начинкой, сформованная для приготовления дома."},"hy":{"name":"Իշլի քյուֆթա (եփելու համար)","description":"Միջուկով հայկական քյուֆթա՝ ձևավորված ու պատրաստ տանը եփելու համար։"}}'),
  ('pelmeni', 'Pelmeni', 'Ready to Cook', 0,
    'Classic filled dumplings, ready to cook at home.', '',
    '/assets/menu/pelmeni.webp', 1, 0, 28, 1,
    '{"ru":{"name":"Пельмени","description":"Классические пельмени для домашнего приготовления."},"hy":{"name":"Պելմենի","description":"Դասական պելմենի՝ տանը եփելու համար։"}}'),
  ('khinkali', 'Khinkali', 'Ready to Cook', 0,
    'Georgian-style pleated dumplings, ready to cook at home.', '',
    '/assets/menu/khinkali.webp', 1, 0, 29, 1,
    '{"ru":{"name":"Хинкали","description":"Грузинские хинкали с традиционными складками, готовые к варке."},"hy":{"name":"Խինկալի","description":"Վրացական ծալքավոր խինկալի՝ պատրաստ տանը եփելու համար։"}}'),
  ('pasuts-tolma', 'Pasuts Tolma', 'Ready to Cook', 0,
    'Traditional Armenian plant-based tolma rolls with a legume filling.', 'Legume filling',
    '/assets/menu/pasuts-tolma.webp', 1, 0, 30, 1,
    '{"ru":{"name":"Пасуц-толма","description":"Традиционная армянская постная толма с начинкой из бобовых.","included":"Начинка из бобовых"},"hy":{"name":"Պասուց տոլմա","description":"Ավանդական հայկական պասուց տոլմա՝ ընդեղենի միջուկով։","included":"Ընդեղենի միջուկ"}}'),
  ('chicken-kyiv-cutlets', 'Chicken Kyiv Cutlets', 'Ready to Cook', 0,
    'Chicken cutlets in the Kyiv style, ready to cook at home.', 'Chicken',
    '/assets/menu/chicken-kyiv-cutlets.webp', 1, 0, 31, 1,
    '{"ru":{"name":"Котлеты по-киевски","description":"Куриные котлеты по-киевски для приготовления дома.","included":"Курица"},"hy":{"name":"Կիևյան կոտլետներ","description":"Հավի կիևյան կոտլետներ՝ տանը պատրաստելու համար։","included":"Հավի միս"}}'),
  ('blinchiki', 'Blinchiki', 'Ready to Cook', 0,
    'Thin rolled crêpes prepared for cooking at home.', '',
    '/assets/menu/blinchiki.webp', 1, 0, 32, 1,
    '{"ru":{"name":"Блинчики","description":"Тонкие свёрнутые блинчики для приготовления дома."},"hy":{"name":"Նրբաբլիթներ (բլինչիկներ)","description":"Բարակ փաթաթված նրբաբլիթներ՝ տանը պատրաստելու համար։"}}'),
  ('tatar-boraki', 'Tatar Boraki', 'Ready to Cook', 0,
    'Wide pieces of dough for the traditional Armenian dish, ready to cook at home.', '',
    '/assets/menu/tatar-boraki.webp', 1, 0, 33, 1,
    '{"ru":{"name":"Татар-бораки","description":"Широкие кусочки теста для традиционного армянского блюда, готовые к варке."},"hy":{"name":"Թաթարի բորակի","description":"Խմորի լայն կտորներ՝ հայկական ավանդական ուտեստը տանը պատրաստելու համար։"}}')
ON CONFLICT(id) DO NOTHING;
