/* Starter shop. Products are real ones that smoke shops commonly sell, checked December 2026.
   Prices are typical US shelf prices, not yours: set your own in Admin. Confirm the hours, phone and tax rate in Admin.
   Vapes and nicotine pouches here are limited to lines the FDA has authorized for sale. */
(function (root) {
  'use strict';
  function seed() {
    const P = (id, cat, name, price, art, c1, c2, desc, o = {}) => ({
      id, cat, name, price: Math.round(price * 100), art, c1, c2, desc, img: '', stock: null, restricted: true, nicotine: false, featured: false, active: true, sale: null, saleEnds: null, ...o
    });
    const N = { nicotine: true }, F = { featured: true }, ALL = { restricted: false }, S = n => ({ sale: Math.round(n * 100) });
    const brown = '#7A3F1D', dark = '#3E2114', red = '#DA291C', gold = '#FBD433', ink = '#27251F', kraft = '#C79A5B', cream = '#F7EBD3', white = '#FFFFFF', steel = '#8C969E', blue = '#5DB7DE', green = '#2E7D32';
    return {
      v: 2, nextNo: 1001,
      shop: { name: 'Smoky Tales Vape & More #3', address: '2715 Loganville Hwy SW, Suite 2C-230, Loganville, GA 30052', phone: '', hours: 'Open daily, 9 am to 9 pm', taxRate: 8 },
      categories: [
        { id: 'cigars', name: 'Cigars', art: 'cigar' }, { id: 'hookah', name: 'Hookah', art: 'hookah' }, { id: 'vapes', name: 'Vapes', art: 'vape' },
        { id: 'pouches', name: 'Nicotine pouches', art: 'tin' }, { id: 'glass', name: 'Glass and pipes', art: 'pipe' }, { id: 'papers', name: 'Rolling papers', art: 'papers' },
        { id: 'lighters', name: 'Lighters', art: 'lighter' }, { id: 'accessories', name: 'Accessories', art: 'grinder' }, { id: 'snacks', name: 'Drinks and snacks', art: 'can' }, { id: 'gifts', name: 'Gifts', art: 'box' }
      ],
      products: [
        P('backwoods', 'cigars', 'Backwoods Original, 5 pack', 8.99, 'cigar', brown, gold, 'Rustic natural-leaf cigars with a frayed end.', { ...N, ...F }),
        P('swisher', 'cigars', 'Swisher Sweets Classic Cigarillos, 2 pack', 2.49, 'cigar', '#8A4B20', red, 'Machine-made cigarillos with a sweet tip.', N),
        P('black-mild', 'cigars', 'Black & Mild Original, single', 1.79, 'cigar', dark, cream, 'Pipe-tobacco cigar with a plastic tip.', N),
        P('dutch', 'cigars', 'Dutch Masters Palma, 2 pack', 2.99, 'cigar', brown, green, 'Everyday machine-made cigars.', N),
        P('macanudo', 'cigars', 'Macanudo Cafe Hyde Park', 9.99, 'cigar', '#A9713F', white, 'Mild premium cigar with a Connecticut Shade wrapper.', N),
        P('romeo', 'cigars', 'Romeo y Julieta 1875 Churchill', 10.99, 'cigar', '#8A4B20', red, 'Mild to medium premium cigar.', N),
        P('oliva-v', 'cigars', 'Oliva Serie V Double Robusto', 12.99, 'cigar', dark, gold, 'Full-bodied Nicaraguan premium cigar.', N),

        P('km-2', 'hookah', 'Khalil Mamoon 2-Hose Trimetal Hookah, 34 in', 159.99, 'hookah', blue, gold, 'Traditional Egyptian hookah with two hoses.', F),
        P('km-3', 'hookah', 'Khalil Mamoon 3-Hose Trimetal Hookah, 34 in', 179.99, 'hookah', red, gold, 'Traditional Egyptian hookah for a group.'),
        P('al-fakher', 'hookah', 'Al Fakher Shisha, 250 g', 15.99, 'tin', gold, red, 'Molasses hookah tobacco. Ask at the counter for flavors in stock.', N),
        P('adalya', 'hookah', 'Adalya Shisha, 250 g', 16.99, 'tin', '#6B3FA0', gold, 'Turkish-style hookah tobacco. Ask for flavors in stock.', N),
        P('fantasia', 'hookah', 'Fantasia Shisha, 200 g', 18.99, 'tin', '#1F6F78', white, 'Hookah tobacco. Ask for flavors in stock.', N),
        P('coconara-120', 'hookah', 'CocoNara Flat Coals, 120 pieces', 13.99, 'box', green, cream, 'Natural coconut shell coals. Light on a coil burner.', S(11.99)),
        P('coconara-20', 'hookah', 'CocoNara Flat Coals, 20 pieces', 6.99, 'box', green, gold, 'Natural coconut shell coals in a small box.'),
        P('three-kings', 'hookah', 'Three Kings Quick-Light Charcoal, box', 24.99, 'box', ink, gold, 'Quick-lighting charcoal tablets in rolls.'),

        P('vuse-device', 'vapes', 'Vuse Alto Device', 14.99, 'vape', ink, blue, 'Rechargeable power unit. Pods sold separately.'),
        P('vuse-golden', 'vapes', 'Vuse Alto Pods, Golden Tobacco, 2 pack', 17.99, 'box', gold, ink, 'Sealed pods for the Vuse Alto. Choose a strength at the counter.', { ...N, ...F }),
        P('vuse-rich', 'vapes', 'Vuse Alto Pods, Rich Tobacco, 4 pack', 28.99, 'box', brown, ink, 'Sealed pods for the Vuse Alto. Choose a strength at the counter.', N),
        P('juul-device', 'vapes', 'JUUL Device', 14.99, 'vape', steel, ink, 'Rechargeable device. Pods sold separately.'),
        P('juul-tobacco', 'vapes', 'JUULpods, Virginia Tobacco, 4 pack', 19.99, 'box', '#B98A4E', white, 'Sealed pods for the JUUL device, 3% or 5%.', N),
        P('juul-menthol', 'vapes', 'JUULpods, Menthol, 4 pack', 19.99, 'box', '#1F8A70', white, 'Sealed pods for the JUUL device, 3% or 5%.', N),
        P('njoy-daily', 'vapes', 'NJOY Daily, Rich Tobacco', 9.99, 'vape', dark, red, 'Single-use e-cigarette in tobacco.', N),

        P('zyn-mint-3', 'pouches', 'ZYN Cool Mint, 3 mg', 5.50, 'tin', blue, white, 'One can of nicotine pouches.', { ...N, ...F }),
        P('zyn-winter-6', 'pouches', 'ZYN Wintergreen, 6 mg', 6.25, 'tin', green, white, 'One can of nicotine pouches.', N),
        P('zyn-smooth-3', 'pouches', 'ZYN Smooth, 3 mg', 5.50, 'tin', steel, white, 'One can of unflavored nicotine pouches.', N),

        P('grav-beaker', 'glass', 'GRAV 8 in Beaker Water Pipe', 99.99, 'pipe', blue, ink, 'Clear borosilicate glass with a stable beaker base.', { ...F, ...S(84.99) }),
        P('gravitron', 'glass', 'GRAV Medium Gravitron', 79.99, 'pipe', '#A7D8E8', steel, 'All-glass gravity water pipe.'),
        P('grav-spoon', 'glass', 'GRAV Classic Spoon', 19.99, 'pipe', green, cream, 'Four-inch glass hand pipe with a deep bowl.'),
        P('grav-sand', 'glass', 'GRAV Sandblasted Spoon', 19.99, 'pipe', steel, gold, 'Glass hand pipe with a frosted grip.'),
        P('grav-taster', 'glass', 'GRAV 12 mm Taster with Silicone Skin', 11.99, 'pipe', red, gold, 'Pocket-size glass taster in assorted colors.'),
        P('grav-sherlock', 'glass', 'GRAV Mini Classic Sherlock', 17.99, 'pipe', '#6B3FA0', blue, 'Small curved glass pipe that stands on its own.'),

        P('raw-kss', 'papers', 'RAW Classic King Size Slim', 1.99, 'papers', kraft, red, 'Unbleached papers, 32 leaves, 110 mm.', F),
        P('raw-114', 'papers', 'RAW Classic 1 1/4', 1.99, 'papers', kraft, red, 'Unbleached everyday-size papers.'),
        P('raw-hemp', 'papers', 'RAW Organic Hemp 1 1/4', 2.50, 'papers', '#A8B57A', red, 'Thin unbleached organic hemp papers.'),
        P('raw-conn', 'papers', 'RAW Connoisseur King Size Slim with Tips', 3.99, 'papers', kraft, ink, 'King size slim papers and tips in one pack.'),
        P('raw-cones', 'papers', 'RAW Classic 1 1/4 Cones, 6 pack', 3.99, 'papers', red, kraft, 'Pre-rolled empty cones with tips.', S(2.99)),
        P('raw-tips', 'papers', 'RAW Pre-Rolled Tips', 2.99, 'papers', cream, red, 'Ready-to-use unbleached paper tips.'),
        P('ocb', 'papers', 'OCB Virgin Slim', 2.49, 'papers', brown, white, 'Unbleached king size slim papers.'),
        P('zigzag', 'papers', 'Zig-Zag Orange 1 1/4', 2.49, 'papers', '#F07F1A', white, 'Classic French-made papers.'),

        P('zippo-200', 'lighters', 'Zippo Classic Brushed Chrome', 20.95, 'lighter', steel, white, 'Windproof refillable metal lighter. Comes without fuel.', { ...ALL, ...F, ...S(17.99) }),
        P('zippo-polish', 'lighters', 'Zippo High Polish Chrome', 25.95, 'lighter', '#B8C2C9', gold, 'Mirror-finish windproof lighter. Comes without fuel.', ALL),
        P('zippo-fluid', 'lighters', 'Zippo Lighter Fluid, 12 oz', 6.99, 'bottle', blue, white, 'Premium fuel for Zippo lighters.', ALL),
        P('zippo-flints', 'lighters', 'Zippo Flints', 1.99, 'box', red, white, 'Replacement flints.', ALL),
        P('clipper', 'lighters', 'Clipper Refillable Lighter', 2.49, 'lighter', gold, red, 'Refillable, with a removable flint tube. Assorted designs.', ALL),
        P('bic', 'lighters', 'BIC Classic Lighter', 1.99, 'lighter', red, white, 'Reliable pocket lighter. Assorted colors.', ALL),

        P('scs-small', 'accessories', 'Santa Cruz Shredder 4-Piece Grinder, small', 54.00, 'grinder', steel, gold, 'Machined aluminum grinder with a magnetic lid.', S(47.99)),
        P('scs-medium', 'accessories', 'Santa Cruz Shredder 4-Piece Grinder, medium', 79.99, 'grinder', '#6B3FA0', gold, 'Machined aluminum, about 2.1 inches across.'),
        P('f420', 'accessories', 'Formula 420 Original Cleaner, 12 oz', 13.99, 'bottle', green, gold, 'Shake-and-rinse cleaner for glass and metal.', { ...ALL, ...S(10.99) }),
        P('raw-tray', 'accessories', 'RAW Metal Rolling Tray, small', 9.99, 'tin', kraft, red, 'Metal tray with curved edges.'),

        P('coke', 'snacks', 'Coca-Cola, 20 oz', 2.49, 'bottle', '#3A1410', red, 'Cold from the cooler.', ALL),
        P('redbull', 'snacks', 'Red Bull, 8.4 oz', 3.49, 'can', '#2A5CAA', steel, 'Cold energy drink.', { ...ALL, ...F }),
        P('monster', 'snacks', 'Monster Energy, 16 oz', 3.49, 'can', ink, '#6CBE45', 'Cold energy drink.', ALL),
        P('water', 'snacks', 'Bottled Water, 16.9 oz', 1.49, 'bottle', '#A7D8E8', white, 'Cold from the cooler.', ALL),
        P('takis', 'snacks', 'Takis Fuego, 4 oz', 2.99, 'chips', '#6B3FA0', red, 'Rolled tortilla chips, hot chili and lime.', { ...ALL, ...S(2.29) }),
        P('cheetos', 'snacks', 'Cheetos Crunchy Flamin’ Hot', 2.79, 'chips', red, '#F07F1A', 'Spicy, crunchy cheese snack.', ALL)
      ],
      orders: []
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = seed;
  else root.smokySeed = seed;
})(typeof self !== 'undefined' ? self : this);
