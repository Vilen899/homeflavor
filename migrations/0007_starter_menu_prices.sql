-- Give the official catalog starter prices while retaining prices already set by the owner.
WITH starter_prices(id, price_cents) AS (
  VALUES
    ('khorovats', 2500),
    ('pork-shish-kebab', 2200),
    ('lamb-shish-kebab', 2900),
    ('chicken-shish-kebab', 2000),
    ('lula-kebab', 2200),
    ('salmon', 2800),
    ('sturgeon', 3400),
    ('tolma', 1800),
    ('ishli-kufta', 1900),
    ('khashlama', 2600),
    ('ghapama', 2200),
    ('gata', 1000),
    ('pastry-rolls', 900),
    ('berry-pie', 2000),
    ('lemon-pie', 1800),
    ('apple-pie', 1800),
    ('cheese-khachapuri', 1500),
    ('meat-khachapuri', 1700),
    ('potato-piroshki', 500),
    ('meat-piroshki', 600),
    ('homemade-bread', 600),
    ('meat-salad', 1200),
    ('stolichny-salad', 1100),
    ('beet-meat-salad', 1200),
    ('vegetable-salad', 900),
    ('salad', 900),
    ('ready-ishli-kufta', 1600),
    ('pelmeni', 1500),
    ('khinkali', 1800),
    ('pasuts-tolma', 1600),
    ('chicken-kyiv-cutlets', 1800),
    ('blinchiki', 1400),
    ('tatar-boraki', 1400)
)
UPDATE menu_items
SET price_cents = starter_prices.price_cents, price_pending = 0
FROM starter_prices
WHERE menu_items.id = starter_prices.id AND menu_items.price_pending = 1;
