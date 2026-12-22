// Real shops, parody names. Where a shop stands and what it sells come from the OpenStreetMap points in the map tiles;
// the name on the sign is changed on purpose: big chains use the hand-written list below, everyone else gets a small,
// always-the-same misspelling. No real logo, slogan or colour scheme is used. Pure module (worker, tests and bake tools).
import econ from './local/economy.json' with { type: 'json' };

// category: what it is, inside style, opening hours [open, close] (close may pass 24), what you can buy [name, US$ price, energy], sign hues
const C = (label, room, hours, items, lines) => ({ label, room, hours, items, lines });
export const CATS = {
  fastfood: C('Fast food', 'fastfood', [7, 23], [['Medium-Big Burger', 7, 22], ['Long Chips', 3.5, 10]], ['Hot-ish. Fast-ish. Food-ish.', 'Now with real napkins.', 'You were hungry. We were near.']),
  restaurant: C('Restaurant', 'restaurant', [11, 23], [['Set meal', 19, 35], ['Soup of yesterday', 8, 15]], ['Table for one? We don\'t judge.', 'The chef is somebody\'s cousin.', 'Voted best on this side of the street.']),
  cafe: C('Café', 'cafe', [6.5, 19], [['Flat-ish white', 4.5, 12], ['Heroic muffin', 3.8, 10]], ['Coffee first. Saving the world second.', 'We will spell your name wrong.', 'Third refill is therapy.']),
  bakery: C('Bakery', 'cafe', [6, 18], [['Warm loaf', 4, 14], ['Sticky bun', 3, 10]], ['Up since four. Rude since five.', 'Bread happens here.']),
  bar: C('Bar', 'bar', [16, 26], [['Root beer', 5, 6], ['Bowl of peanuts', 4, 8]], ['Leave the cape at the door.', 'Loud on Fridays. Sorry on Saturdays.']),
  grocery: C('Supermarket', 'market', [7, 23], [['Bag of apples', 5, 16], ['Sandwich', 6, 18]], ['Aisle nine has everything else.', 'Low prices, high shelves.']),
  convenience: C('Corner shop', 'market', [0, 24], [['Energy drink', 3, 20], ['Rice ball', 2.2, 10]], ['Open when you shouldn\'t be awake.', 'Batteries, milk, regret.']),
  clothes: C('Clothes shop', 'clothes', [10, 20], [['Plain T-shirt', 18, 0], ['Sensible coat', 90, 0]], ['Capes are not returnable.', 'Looks good from space.']),
  shop: C('Shop', 'shop', [10, 19], [['A useful thing', 15, 0], ['A less useful thing', 9, 0]], ['We have the thing.', 'Everything you came in for, nearly.']),
  electronics: C('Electronics', 'shop', [10, 20], [['Phone charger', 15, 0], ['Spare headphones', 35, 0]], ['Turn it off and on again.', 'Yesterday\'s tomorrow, today.']),
  books: C('Bookshop', 'library', [9.5, 19], [['Paperback', 14, 5], ['Comic', 5, 5]], ['Quiet, please. Louder, books.', 'The ending is on the last page.']),
  pharmacy: C('Pharmacy', 'pharmacy', [8, 21], [['Plasters', 5, 15], ['Vitamin fizz', 8, 20]], ['Take two and stop flying.', 'Bandages in hero size.']),
  bank: C('Bank', 'bank', [9, 17], [], ['Your money misses you.', 'A vault you can almost trust.']),
  hotel: C('Hotel', 'hotel', [0, 24], [['Nap in a room', 60, 100]], ['Sleep near other people.', 'The pillow is included.']),
  beauty: C('Hair and beauty', 'salon', [9, 19], [['Trim', 28, 0]], ['Helmet hair specialists.', 'You look windswept.']),
  fuel: C('Fuel station', 'market', [0, 24], [['Coffee to go', 2.5, 10], ['Windscreen wash', 6, 0]], ['Go juice for cars and people.', 'Pump, pay, vanish.']),
  car: C('Garage', 'garage', [8, 18], [['Wheel check', 40, 0]], ['We heard that noise too.', 'Dents by heroes: ask for a quote.']),
  cinema: C('Cinema', 'theatre', [11, 25], [['Film ticket', 13, 8]], ['The popcorn costs more than the film.']),
  gym: C('Gym', 'gym', [5, 23], [['Day pass', 15, 15]], ['Lift something smaller than a bus.']),
  office: C('Offices', 'office', [8, 18], [], ['Synergy lives here.', 'Meetings about meetings.']),
  clinic: C('Clinic', 'hospital', [8, 19], [['Check-up', 45, 40]], ['Say "ah". Not that loud.']),
  hospital: C('Hospital', 'hospital', [0, 24], [['Patch-up', 80, 100]], ['Emergency entrance around the back.']),
  school: C('School', 'school', [7.5, 17], [], ['No flying in the corridors.']),
  library: C('Library', 'library', [9, 20], [], ['Shh.']),
  museum: C('Museum', 'museum', [10, 18], [['Ticket', 16, 5]], ['Please do not lift the exhibits.']),
  theatre: C('Theatre', 'theatre', [17, 24], [['Seat', 40, 8]], ['Tonight: drama.']),
  civic: C('Public building', 'office', [8, 18], [], ['Please take a number.']),
  worship: C('Place of worship', 'worship', [6, 21], [], ['All are welcome.']),
  police: C('Police station', 'office', [0, 24], [], ['Thanks for the help. Mostly.']),
  fire: C('Fire station', 'garage', [0, 24], [], ['We were on our way.']),
};
export const CAT_IDS = Object.keys(CATS);

const BY = {
  fast_food: 'fastfood', food_court: 'fastfood', restaurant: 'restaurant', cafe: 'cafe', ice_cream: 'cafe', tea: 'cafe', coffee: 'cafe', bakery: 'bakery', pastry: 'bakery', confectionery: 'bakery', chocolate: 'bakery',
  bar: 'bar', pub: 'bar', nightclub: 'bar', biergarten: 'bar', beer: 'bar', alcohol: 'grocery', wine: 'grocery', supermarket: 'grocery', grocery: 'grocery', greengrocer: 'grocery', butcher: 'grocery', seafood: 'grocery', deli: 'grocery', marketplace: 'grocery',
  convenience: 'convenience', kiosk: 'convenience', newsagent: 'convenience', tobacco: 'convenience', clothes: 'clothes', shoes: 'clothes', bag: 'clothes', boutique: 'clothes', fashion_accessories: 'clothes', jewelry: 'clothes', watches: 'clothes', tailor: 'clothes', department_store: 'clothes', mall: 'clothes',
  electronics: 'electronics', mobile_phone: 'electronics', computer: 'electronics', hifi: 'electronics', camera: 'electronics', photo: 'electronics', video_games: 'electronics', books: 'books', stationery: 'books', music: 'books', video: 'books',
  chemist: 'pharmacy', pharmacy: 'pharmacy', optician: 'pharmacy', bank: 'bank', atm: null, hotel: 'hotel', motel: 'hotel', hostel: 'hotel', guest_house: 'hotel', apartment: 'hotel', hairdresser: 'beauty', beauty: 'beauty', cosmetics: 'beauty', perfumery: 'beauty', tattoo: 'beauty', massage: 'beauty',
  fuel: 'fuel', car: 'car', car_repair: 'car', car_parts: 'car', tyres: 'car', motorcycle: 'car', bicycle: 'car', cinema: 'cinema', fitness_centre: 'gym', sports_centre: 'gym', swimming_pool: 'gym',
  clinic: 'clinic', doctors: 'clinic', dentist: 'clinic', veterinary: 'clinic', hospital: 'hospital', school: 'school', kindergarten: 'school', college: 'school', university: 'school', library: 'library', museum: 'museum', gallery: 'museum', theatre: 'theatre', arts_centre: 'theatre',
  townhall: 'civic', courthouse: 'civic', post_office: 'civic', community_centre: 'civic', police: 'police', fire_station: 'fire', place_of_worship: 'worship', christian: 'worship', muslim: 'worship', jewish: 'worship', buddhist: 'worship', shinto: 'worship', hindu: 'worship', sikh: 'worship', taoist: 'worship',
};
const BY_CLASS = { shop: 'shop', office: 'office', clothing_store: 'clothes', lodging: 'hotel', fast_food: 'fastfood', restaurant: 'restaurant', cafe: 'cafe', bar: 'bar', beer: 'bar', grocery: 'grocery', alcohol_shop: 'grocery', bakery: 'bakery', butcher: 'grocery', music: 'books', hospital: 'hospital', doctors: 'clinic', dentist: 'clinic', school: 'school', college: 'school', library: 'library', bank: 'bank', fuel: 'fuel', car: 'car', place_of_worship: 'worship', police: 'police', fire_station: 'fire', cinema: 'cinema', theatre: 'theatre', museum: 'museum', art_gallery: 'museum', town_hall: 'civic', post: 'civic', ice_cream: 'cafe', hairdresser: 'beauty', laundry: 'shop' };
export const PUBLIC = new Set(['hospital', 'school', 'library', 'museum', 'theatre', 'civic', 'worship', 'police', 'fire', 'clinic']); // these are not brands
export function categoryOf(p) { const s = p.subclass; return s in BY ? BY[s] : BY_CLASS[p.class] ?? null; }

/** Big chains, by hand. The left side only recognises the map label; it is never shown. */
export const CHAINS = [
  [/^(ronald )?mc ?donald|マクドナルド|麦当劳/i, 'BlcDonalds'], [/^star ?bucks|スターバックス|星巴克/i, 'Starbunks'], [/^burger king/i, 'Burger Thing'], [/^subway$/i, 'Subweigh'], [/^kfc|kentucky fried|ケンタッキー|肯德基/i, 'KFSea'], [/^wendy/i, 'Windy\'s Buns'], [/^dunkin/i, 'Plunkin\' Doughnots'], [/^taco bell/i, 'Taco Knell'], [/^chipotle/i, 'Chipoodle'], [/^domino/i, 'Bominoze Pizza'], [/^pizza hut/i, 'Pizza Mutt'], [/^papa john/i, 'Poppa Jawn\'s'], [/^popeye/i, 'Pop-Ayes'], [/^chick-?fil-?a/i, 'Chick-Fill-Eh'], [/^five guys/i, 'Nine Guys'], [/^shake shack/i, 'Shake Shed'], [/^panera/i, 'Paneerah Bread'], [/^sbarro/i, 'Sbrrrro'], [/^tim horton/i, 'Tom Hortense'], [/^pret/i, 'Fret-à-Mangle'], [/^costa( coffee)?$/i, 'Costa Lotta Coffee'], [/^greggs/i, 'Eggregs'], [/^nando/i, 'Mandon\'t\'s'], [/^sonic/i, 'Sonnet Drive-In'], [/^arby/i, 'Barby\'s'], [/^jack in the box/i, 'Jeff in the Box'], [/^ihop/i, 'I-Hopped'], [/^denny/i, 'Dunny\'s'], [/^waffle house/i, 'Waffle Mouse'],
  [/^7-? ?eleven|セブン-?イレブン|seven eleven/i, '7-Elephant'], [/^family ?mart|ファミリーマート|全家/i, 'FamilyMarch'], [/^lawson|ローソン/i, 'Lawnsun'], [/^ministop|ミニストップ/i, 'MiniStoop'], [/^walmart/i, 'Wallmutt'], [/^target$/i, 'Tarjet'], [/^costco/i, 'Cosstow'], [/^cvs/i, 'SeeVeeEss-ish'], [/^walgreen/i, 'Wallbeans'], [/^duane reade/i, 'Dwayne Reads'], [/^rite aid/i, 'Wrong Aid'], [/^whole foods/i, 'Hole Foods'], [/^trader joe/i, 'Trader Moe\'s'], [/^publix/i, 'Publick\'s'], [/^kroger/i, 'Croaker'], [/^aldi/i, 'Oldi'], [/^lidl/i, 'Riddl'], [/^tesco/i, 'Tessgo'], [/^sainsbury/i, 'Stainsbury\'s'], [/^carrefour/i, 'Carrefive'], [/^spar$/i, 'Spare'], [/^wawa/i, 'Wahwah'], [/^circle k/i, 'Square K'],
  [/^apple( store)?$|^apple /i, 'Appull'], [/^h&m|^h & m/i, 'H&Hmm'], [/^zara/i, 'Tsara'], [/^uniqlo|ユニクロ/i, 'Uniklow'], [/^nike/i, 'Mikey'], [/^adidas/i, 'Abidas'], [/^gap$/i, 'The Gasp'], [/^old navy/i, 'Old Gravy'], [/^levi/i, 'Lefty\'s'], [/^macy/i, 'Maisie\'s'], [/^sephora/i, 'Sephoria'], [/^gucci/i, 'Goochy'], [/^louis vuitton/i, 'Lewis Futon'], [/^prada/i, 'Prahdah'], [/^foot ?locker/i, 'Foot Blocker'], [/^best buy/i, 'Decent Buy'], [/^game ?stop/i, 'GameStoop'], [/^disney/i, 'Dizzy Store'], [/^lego/i, 'Letgo Bricks'], [/^m&m/i, 'W&W\'s'], [/^hershey/i, 'Hershee\'s'], [/^ikea/i, 'Eye-Keya'], [/^home depot/i, 'Home Despot'], [/^t-?mobile/i, 'Tea-Mobile'], [/^verizon/i, 'Horizen'], [/^at&t/i, 'ATV&T'], [/^vodafone/i, 'Yodafone'], [/^barnes (&|and) noble/i, 'Barns & Nibble'], [/^hard rock/i, 'Soft Rock Café'], [/^bubba gump/i, 'Blubba Shrimp'], [/^tully/i, 'Tulip\'s'], [/^doutor|ドトール/i, 'Dootoor'], [/^yoshinoya|吉野家/i, 'Yoshinowhy'], [/^matsuya|松屋/i, 'Matsuyeah'], [/^sukiya|すき家/i, 'Sooky-ya'], [/^mos burger|モスバーガー/i, 'Moss Burger'], [/^don quijote|ドン・キホーテ/i, 'Don Quixnot'],
  [/^(jpmorgan )?chase/i, 'Chaise Bank'], [/^bank of america/i, 'Bonk of America'], [/^wells fargo/i, 'Wells Cargo'], [/^citi ?bank|^citi$/i, 'Kittybank'], [/^td bank/i, 'Tee-Dee Bank'], [/^capital one/i, 'Capital Won'], [/^hsbc/i, 'HSBeeSea'], [/^barclays/i, 'Barklays'], [/^santander/i, 'Santa Under'], [/^fedex/i, 'FredEx'], [/^ups( store)?$|the ups store/i, 'The Oops Store'], [/^dhl/i, 'D-Aitch-Ell'],
  [/^shell/i, 'Smell'], [/^bp$/i, 'BeePee'], [/^exxon/i, 'Eggson'], [/^mobil/i, 'Wobil'], [/^chevron/i, 'Shevrong'], [/^texaco/i, 'Tex-Taco'], [/^total(energies)?/i, 'Tootal'], [/^esso/i, 'Espresso Fuel'],
  [/hilton/i, 'Hiltoon'], [/marriot/i, 'Merryott'], [/hyatt/i, 'High Hat'], [/^holiday inn/i, 'Holiday In-Law'], [/^best western/i, 'Pretty Good Western'], [/sheraton/i, 'Sharaton'], [/^hampton/i, 'Hamster Inn'], [/^ibis/i, 'Eye Biscuit'], [/^premier inn/i, 'Previous Inn'], [/^westin/i, 'Eastin'], [/^four seasons/i, 'Three Seasons'], [/^ritz/i, 'The Ditz'], [/^amc /i, 'EmCee Cinemas'], [/^regal/i, 'Illegal Cinemas'], [/^planet fitness/i, 'Planet Witness'], [/^equinox/i, 'Equisocks'], [/^nintendo/i, 'Mintendough'], [/^pok[eé]mon/i, 'Pocket Lemon'],
];

export const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
const GENERIC = new Set('the a of and de la le el los las du des di da & bar cafe café coffee pizza pizzeria deli hotel hostel inn restaurant ristorante restaurante grill kitchen house shop store market supermarket bank pharmacy drugs salon nails nail hair beauty spa barber bakery bistro pub tavern lounge club wine liquor liquors grocery food foods thai chinese indian mexican italian sushi ramen noodle noodles bbq burger burgers chicken fish tea ice cream juice bagels bagel gourmet express fashion shoes jewelry gifts souvenir souvenirs cleaners laundry laundromat dry optical dental eye care fitness gym yoga studio center centre street avenue new york city east west north south upper lower first second third broadway park plaza square tokyo london paris auto car parking garage books book music phone mobile wireless repair hardware home design art gallery cinema theatre theater'.split(' '));
const SWAP = { b: 'gw', c: 'gw', d: 'bw', f: 'g', g: 'bw', h: 'gw', j: 'gm', k: 'gw', l: 'bw', m: 'wb', n: 'gw', p: 'bg', q: 'g', r: 'bg', s: 'bz', t: 'gw', v: 'bw', w: 'gb', x: 'z', y: 'w', z: 'bg' };
const VOWEL = { a: 'oo', e: 'ee', i: 'oo', o: 'oo', u: 'oo' };
const RUDE = /f+u+c?k|sh[i1]t|c[uo]n+t|d[i1]c?k|c[o0]c?k|p[i1]s+|t[i1]t|n[i1]g+|f[a4]g|wh?or|slut|cum|arse|anus|poo|boob|pus+y|kike|spic|gook|coon|chink|wank|bast|wog|rape|nazi|jew|goy|gypo|homo|bum|butt|muff|knob|turd|gay|lesb|tran+y|dyke|hoe|ho$|suck|butt|piss|poof|jap|nip|cracker|mong|spaz|retard|nonce|gimp|wop|dago|paki/i;
const isLatin = (s) => /^[\u0000-\u024f\u1e00-\u1eff\u2010-\u203a]+$/.test(s);
const isEastAsian = (s) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

function bend(word, seed) {
  const cap = word[0] !== word[0].toLowerCase(), w = word.toLowerCase(), m = w.match(/^([^aeiouyà-ÿ]*)([aeiouyà-ÿ])?(.*)$/);
  const [, on, v = '', rest] = m; let out;
  if (on && on[0] in SWAP && (on.length > 1 || seed % 3 !== 0)) out = SWAP[on[0]][(seed >>> 4) % 2 % SWAP[on[0]].length] + v + rest; // Joe's -> Moe's
  else if (v in VOWEL) out = on + VOWEL[v] + rest; // Rao's -> Rooo's is trimmed below
  else out = w + 'ish';
  out = out.replace(/o{3,}/g, 'oo').replace(/e{3,}/g, 'ee');
  return cap ? out[0].toUpperCase() + out.slice(1) : out;
}
/** The always-the-same parody of a shop's name. Whatever goes in, something different comes out. */
export function goofy(name, label = 'Shop') {
  const s = String(name).trim();
  for (const [re, to] of CHAINS) if (re.test(s)) return to;
  const seed = seedOf(s);
  if (isLatin(s)) {
    const words = s.slice(0, 40).split(/\s+/); let i = words.findIndex((w) => /[a-z]{2}/i.test(w) && !GENERIC.has(w.toLowerCase().replace(/['’.,]/g, '')));
    if (i < 0) { const twist = ['Almost ', 'Definitely Not ', 'Probably ', 'Another '][seed % 4]; return (twist + words.slice(0, 3).join(' ')).slice(0, 30); }
    for (let t = 0; t < 6; t++) {
      const w = words[i], bare = w.replace(/^[^a-zà-ÿ]+/i, ''), next = bare ? bend(bare.toUpperCase() === bare && bare.length > 3 ? bare[0] + bare.slice(1).toLowerCase() : bare, seed + t * 7) : w;
      const all = [...words.slice(0, i), next, ...words.slice(i + 1)].slice(0, 5).join(' ');
      if (next.toLowerCase() !== bare.toLowerCase() && (!RUDE.test(next) || RUDE.test(bare)) && !CHAINS.some(([re]) => re.test(all))) return all.length > 30 ? all.slice(0, 29).trim() + '…' : all;
    }
    return 'Not Quite ' + label;
  }
  if (isEastAsian(s)) { // swap two neighbouring characters inside the name (never the last one, which is usually the "shop" word)
    const ch = Array.from(s.split(/[\s(（]/)[0]).slice(0, 10);
    for (let t = 0; t < ch.length - 1; t++) { const k = (seed + t) % Math.max(1, ch.length - 1); if (ch[k] !== ch[k + 1] && !/[ーっゃゅょッャュョァィゥェォ]/.test(ch[k] + ch[k + 1])) { [ch[k], ch[k + 1]] = [ch[k + 1], ch[k]]; return ch.join(''); } }
    return ch.join('') + '２';
  }
  return ['Corner ', 'Friendly ', 'Lucky ', 'Sunny ', 'Grand ', 'Little '][seed % 6] + label; // other scripts: a plain local shop, rather than a clumsy misspelling
}

/** A tile point -> [category index, sign text] or null. Public institutions keep their real names; shops never do. */
export function businessRow(p) {
  const cat = categoryOf(p); if (!cat) return null;
  const native = typeof p.name === 'string' ? p.name.replace(/[\x00-\x1f]/g, '').trim() : ''; if (!native) return null;
  const latin = p['name:latin'] || p.name_en || p['name:en'];
  if (PUBLIC.has(cat)) return [CAT_IDS.indexOf(cat), native.slice(0, 34), cat === 'worship' ? String(p.subclass || '') : ''];
  const src = isLatin(native) || isEastAsian(native) ? native : typeof latin === 'string' && isLatin(latin) ? latin : native;
  return [CAT_IDS.indexOf(cat), goofy(src, CATS[cat].label), ''];
}

/** Real price level of a country against the United States (World Bank), softened so nothing is free. */
export function priceLevel(country) { const p = econ[country]?.[0]; return Math.max(0.15, Math.min(1.6, p ?? 0.6)); }
export const economyOf = (country) => { const e = econ[country] ?? [0.6, 8000, 20, 22, 58, 6, 25, 10]; return { price: e[0] ?? 0.6, gdp: e[1], farm: e[2] ?? 20, industry: e[3] ?? 22, services: e[4] ?? 58, jobless: e[5] ?? 6, kids: e[6] ?? 25, old: e[7] ?? 10 }; };
export function isOpen(cat, hour) { const [a, b] = CATS[cat].hours; return (hour >= a && hour < b) || (b > 24 && hour < b - 24); }
const clock = (h) => { const H = Math.floor(h) % 24, m = Math.round((h % 1) * 60); return `${String(H).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
const NUM = ['a retired acrobat', 'two brothers who no longer speak', 'somebody\'s grandmother', 'a former weather presenter', 'a very tired accountant', 'three flatmates', 'a man who misread the lease', 'the neighbour'];
/** Everything the game says about one shop. All of it is invented except what kind of place it is and where. */
export function profile(shop, country, hour) {
  const c = CATS[shop.cat], s = seedOf(shop.name), P = priceLevel(country), year = 1890 + (s % 132);
  const money = (usd) => Math.max(0.2, Math.round(usd * P * (0.9 + ((s >>> 8) % 20) / 100) * 10) / 10);
  const pub = PUBLIC.has(shop.cat);
  return {
    name: shop.name, kind: c.label, open: isOpen(shop.cat, hour), hours: c.hours[0] === 0 && c.hours[1] === 24 ? 'Always open' : `${clock(c.hours[0])} to ${clock(c.hours[1])}`,
    line: c.lines[s % c.lines.length], about: pub ? '' : `Opened in ${year} by ${NUM[(s >>> 5) % NUM.length]}. Staff: ${2 + ((s >>> 9) % 14)}.`,
    items: c.items.map(([name, usd, energy]) => ({ name, price: money(usd), energy })),
  };
}
/** Shops arrive from the worker packed as [x, z, category, name, faith]; unpack once per tile. */
export const unpackShops = (rows) => (rows || []).map((r, k) => ({ x: r[0], z: r[1], cat: CAT_IDS[r[2]], name: r[3], faith: r[4] || '', k }));
