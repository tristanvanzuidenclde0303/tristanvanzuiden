import { EUR_PER_USD, type ProductionMode } from './costs';
import type { DataOrigin } from './origin';
import type { RenderLayer, SubtitleCue } from './video';

/** Short Factory: one order → research, ideas, scripts, cartoon scenes, voice, a 9:16 render and your review. */

export const SF_ROLES = ['narrator', 'king', 'queen', 'pope', 'knight', 'monk', 'peasant', 'jester', 'scholar', 'merchant', 'soldier', 'doctor', 'judge', 'roman', 'viking', 'pirate', 'pharaoh', 'clerk', 'noble', 'angel', 'greek', 'general', 'trooper', 'caesar', 'artist', 'cyclist', 'nero', 'officer', 'german', 'longhair', 'thor', 'bride', 'loki', 'freyja', 'giant', 'violet', 'captain', 'castaway', 'trickster', 'builder', 'mare', 'stallion', 'foal', 'sailor', 'saint', 'pig', 'chicken', 'gull', 'cow', 'horse', 'dog', 'cat', 'rat'] as const;
export const SF_EXPRESSIONS = ['happy', 'shocked', 'angry', 'smug', 'confused', 'scared', 'sad', 'dizzy', 'burning'] as const;
export const SF_ACTIONS = ['idle', 'talk', 'walk', 'run', 'jump', 'point', 'wave', 'panic', 'dance', 'fall', 'think', 'fight', 'laugh', 'thrown', 'push', 'bow', 'sneak', 'cry', 'clap', 'shrug', 'facepalm', 'cheer', 'sleep', 'hide', 'play_dead'] as const;
export const SF_PROPS = ['none', 'bucket', 'sword', 'scroll', 'coin', 'book', 'torch', 'mug', 'bread', 'quill', 'letter', 'bag', 'ball', 'needle', 'brush', 'chains', 'lyre', 'scissors', 'cigar', 'crown', 'hammer', 'fish', 'toothbrush', 'baby', 'flashlight', 'flashlight_rod', 'fish_hook', 'medal', 'mallet', 'bone'] as const;
export const SF_SETTINGS = ['castle', 'throne_room', 'village', 'church', 'battlefield', 'market', 'courtroom', 'dungeon', 'tavern', 'street', 'forest', 'sea', 'desert', 'rome', 'egypt', 'laboratory', 'window', 'falling', 'dung_heap', 'office', 'road', 'trench', 'longship', 'arena', 'temple', 'tank_camp', 'pirate_ship', 'island', 'speaker_truck', 'theater', 'chariot_race', 'no_mans_land', 'no_mans_night', 'trench_night', 'asgard', 'giant_land', 'goat_cart', 'feast_hall', 'giant_throne', 'ship_deck', 'ship_cabin', 'ship_rammed', 'iceberg_night', 'lifeboat', 'lifeboat_night', 'sinking_ship', 'propellers', 'cargo_sinking', 'raft', 'raft_ship', 'raft_fish', 'raft_plane', 'raft_sunset', 'raft_rescue', 'navy_office', 'price_sky', 'wall_build', 'wall_gate', 'horse_meet', 'horse_chase', 'horse_chase_man', 'stable', 'gold_church', 'crypt', 'tomb_broken', 'tomb_open', 'harbor_pull', 'ship_storm', 'ship_calm', 'two_shrines', 'prison_cell', 'shore_night', 'map'] as const;
export const SF_CAMERAS = ['static', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'shake', 'close_up'] as const;
export const SF_SFX = ['none', 'pop', 'whoosh', 'boing', 'splash', 'thud', 'bell', 'drum', 'sting'] as const;

export type SfRole = (typeof SF_ROLES)[number];
export type SfExpression = (typeof SF_EXPRESSIONS)[number];
export type SfAction = (typeof SF_ACTIONS)[number];
export type SfProp = (typeof SF_PROPS)[number];
export type SfSetting = (typeof SF_SETTINGS)[number];
export type SfCamera = (typeof SF_CAMERAS)[number];
export type SfSfx = (typeof SF_SFX)[number];

export const SF_SETTING_LABELS: Record<SfSetting, string> = {
  castle: 'Kasteel', throne_room: 'Troonzaal', village: 'Dorp', church: 'Kerk', battlefield: 'Slagveld', market: 'Markt', courtroom: 'Rechtszaal', dungeon: 'Kelder',
  tavern: 'Herberg', street: 'Straat', forest: 'Bos', sea: 'Zee', desert: 'Woestijn', rome: 'Rome', egypt: 'Egypte', laboratory: 'Werkplaats', window: 'Zaal met raam', falling: 'Vallend langs de muur', dung_heap: 'Mesthoop', office: 'Schrijfkamer', road: 'Onderweg', trench: 'Loopgraaf', longship: 'Vikingschip', arena: 'Renbaan of arena', temple: 'Griekse tempel', tank_camp: 'Kamp met opblaastanks', pirate_ship: 'Piratenschip', island: 'Eiland', speaker_truck: 'Vrachtwagen met luidsprekers', theater: 'Romeins theater', chariot_race: 'Wagenrennen met tien paarden', no_mans_land: 'Niemandsland, overdag', no_mans_night: 'Niemandsland, nacht', trench_night: 'Loopgraaf, nacht', asgard: 'Asgard, de godenburcht', giant_land: 'Land van de reuzen', goat_cart: 'Wagen met twee bokken', feast_hall: 'Feestzaal van de reuzen', giant_throne: 'Troonzaal van de reuzen', ship_deck: 'Dek van een oceaanstomer', ship_cabin: 'Hut op een schip', ship_rammed: 'Oorlogsschip ramt een stomer', iceberg_night: 'IJsberg, nacht', lifeboat: 'Reddingsboot, dag', lifeboat_night: 'Reddingsboot bij een zinkend schip, nacht', sinking_ship: 'Zinkend schip', propellers: 'Reddingsboot bij de schroeven', cargo_sinking: 'Vrachtschip zinkt', raft: 'Vlot op zee', raft_ship: 'Vlot, schip vaart voorbij', raft_fish: 'Vlot met drogende vis', raft_plane: 'Vlot, vliegtuigen komen over', raft_sunset: 'Vlot bij zonsondergang', raft_rescue: 'Vlot, vissersboot redt hem', navy_office: 'Keuring bij de marine', price_sky: 'Asgard, zon en maan met prijskaartje', wall_build: 'Bouw van de muur, winter', wall_gate: 'Muur zonder poort', horse_meet: 'Open plek in het bos, nacht', horse_chase: 'Paarden rennen door de nacht', horse_chase_man: 'Paarden rennen, bouwer erachteraan', stable: 'Stal', gold_church: 'Kerk met pelgrims en goud', crypt: 'Oud graf in de kerk', tomb_broken: 'Graf breekt open', tomb_open: 'Open graf met botten', harbor_pull: 'Haven, stad trekt aan de riem', ship_storm: 'Schip in de storm', ship_calm: 'Schip in de zon', two_shrines: 'Bari en Venetië', prison_cell: 'Gevangeniscel, nacht', shore_night: 'Rotskust met zoeklicht, nacht', map: 'Landkaart met route',
};
/** How a whole Short is drawn. Every new Short gets the look that was used least, so the channel does not show the same picture again and again. */
export const SF_LOOKS = ['sunny', 'storybook', 'night', 'paper', 'film', 'depth'] as const;
export type SfLook = (typeof SF_LOOKS)[number];
export const SF_LOOK_LABELS: Record<SfLook, string> = { sunny: 'Zonnig, grote hoofden', storybook: 'Oud prentenboek, lange poppetjes', night: 'Donker met spotlicht', paper: 'Papier en schaar, geknipte laagjes', film: 'Filmdiepte, avondzon', depth: '3D-decor met bewegende camera' };
/** Places that exist as a real 3D set. In the look depth every other place is drawn like film. */
export const SF_SETS_3D = ['prison_cell', 'dungeon', 'crypt', 'throne_room', 'feast_hall', 'tavern', 'office', 'laboratory', 'navy_office', 'courtroom', 'church', 'stable', 'ship_cabin', 'street', 'village', 'market', 'castle', 'battlefield', 'forest', 'horse_meet', 'road', 'desert', 'egypt', 'rome', 'temple', 'theater', 'arena', 'asgard', 'giant_land', 'giant_throne', 'trench', 'trench_night', 'no_mans_land', 'no_mans_night', 'island', 'shore_night', 'sea', 'pirate_ship', 'longship', 'ship_deck'] as const satisfies readonly SfSetting[];
export type SfSet3d = (typeof SF_SETS_3D)[number];

/** Acted scenes for the look depth: one real place, a crowd that does something, and a camera that travels through it. */
export const SF_ACTS = ['sledge_pour', 'sledge_men', 'sledge_dry', 'sledge_boss', 'sledge_mud', 'sledge_slide', 'sledge_half', 'sledge_end', 'tomb_painting', 'grains_dry', 'grains_wet', 'grains_firm', 'alps_march', 'alps_wait', 'alps_goat', 'alps_count', 'alps_who', 'alps_home', 'map_zoom', 'map_out', 'map_route', 'map_fight', 'moai_walk', 'moai_laugh', 'moai_drag', 'moai_fallen', 'moai_belly', 'moai_ropes', 'moai_go', 'moai_fridge', 'moai_end', 'nero_dead', 'nero_sing', 'nero_gate', 'nero_baby', 'nero_clap', 'nero_wall', 'nero_drop', 'nero_line', 'nero_end', 'pisa_lean', 'pisa_sink', 'pisa_taller', 'pisa_concrete', 'pisa_closed', 'pisa_lead', 'pisa_drill', 'pisa_back', 'pisa_photo', 'rabbit_run', 'rabbit_party', 'rabbit_crates', 'rabbit_stare', 'rabbit_climb', 'rabbit_flank', 'rabbit_coach', 'rabbit_farm', 'rabbit_end', 'emu_hat', 'emu_wheat', 'emu_ask', 'emu_ambush', 'emu_scatter', 'emu_truck', 'emu_lookout', 'emu_home', 'emu_medal', 'lisa_grab', 'lisa_case', 'lisa_door', 'lisa_gone', 'lisa_crowd', 'lisa_police', 'lisa_sell', 'lisa_end', 'dance_start', 'dance_days', 'dance_join', 'dance_cure', 'dance_stage', 'dance_worse', 'dance_ban', 'dance_shoes', 'dance_end', 'xerxes_whip', 'xerxes_army', 'xerxes_bridge', 'xerxes_storm', 'xerxes_lash', 'xerxes_chains', 'xerxes_ships', 'xerxes_cross', 'xerxes_end', 'vasa_sink', 'vasa_king', 'vasa_guns', 'vasa_test', 'vasa_tell', 'vasa_sail', 'vasa_down', 'vasa_blame', 'vasa_end', 'year_not', 'year_broken', 'year_priests', 'year_idea', 'year_months', 'year_long', 'year_new', 'year_july', 'year_end', 'plato_human', 'plato_says', 'plato_clap', 'plato_jar', 'plato_pluck', 'plato_behold', 'plato_stare', 'plato_nails', 'plato_end', 'cleo_bag', 'cleo_out', 'cleo_caesar', 'cleo_boat', 'cleo_pack', 'cleo_guard', 'cleo_open', 'cleo_brother', 'cleo_end', 'david_nose', 'david_block', 'david_size', 'david_dust', 'david_climb', 'david_tap', 'david_ask', 'david_end', 'potato_guard', 'potato_yuck', 'potato_prison', 'potato_plan', 'potato_wonder', 'potato_night', 'potato_steal', 'potato_king', 'potato_end', 'bear_in', 'bear_dog', 'bear_rule', 'bear_walk', 'bear_search', 'bear_ask', 'bear_class', 'bear_end', 'island_drop', 'island_hunt', 'island_slow', 'island_steal', 'island_tie', 'island_silly', 'island_above', 'island_rule', 'island_freeze', 'island_night', 'island_new', 'island_end', 'ice_drop', 'ice_dome', 'ice_pour', 'ice_deep', 'ice_bath', 'ice_cloud', 'ice_space', 'ice_blanket', 'ice_freeze', 'ice_wall', 'ice_store', 'ice_end', 'balls_pump', 'balls_sink', 'balls_tap', 'balls_crane', 'balls_case', 'balls_rage', 'balls_days', 'balls_cut', 'balls_shake', 'balls_rise', 'balls_hug', 'balls_patent', 'balls_duck', 'balls_end', 'hotel_up', 'hotel_mud', 'hotel_street', 'hotel_hole', 'hotel_rage', 'hotel_hero', 'hotel_screws', 'hotel_turn', 'hotel_tilt', 'hotel_soup', 'hotel_steps', 'hotel_window', 'hotel_city', 'hotel_end', 'rope_cut', 'rope_snap', 'rope_stairs', 'rope_thick', 'rope_bed', 'rope_spring', 'rope_secret', 'rope_nobody', 'rope_show', 'rope_axe', 'rope_fall', 'rope_stop', 'rope_sky', 'rope_end', 'elly_march', 'elly_scared', 'elly_worst', 'elly_wire', 'elly_swap', 'elly_late', 'elly_sums', 'elly_six', 'elly_four', 'elly_circus', 'elly_step', 'elly_hold', 'elly_today', 'elly_end', 'dog_bark', 'dog_annoyed', 'dog_eyes', 'dog_stranger', 'dog_leaves', 'dog_won', 'dog_again', 'dog_score', 'dog_truth', 'dog_sunday', 'dog_guard', 'dog_hug', 'dog_ready', 'dog_sock', 'dog_stink', 'dog_newtoy', 'dog_nose', 'dog_scan', 'dog_brain', 'dog_glow', 'dog_leave', 'dog_search', 'dog_basket', 'dog_chin', 'dog_key', 'dog_got', 'dog_missing', 'dog_door', 'dog_clock', 'dog_full', 'dog_fade', 'dog_tell', 'dog_cars', 'dog_yours', 'dog_late', 'dog_bowl', 'dog_past', 'dog_down', 'dog_stop', 'dog_home', 'dog_time', 'crash_hook', 'crash_race', 'crash_steel', 'crash_hammer', 'crash_soft', 'crash_dent', 'crash_paper', 'crash_egg', 'crash_hard', 'crash_cheer', 'crash_yolk', 'crash_fold', 'crash_alive', 'crash_why', 'crash_slow', 'crash_today', 'stop_never', 'stop_fake', 'stop_house', 'stop_forget', 'stop_wake', 'stop_sixty', 'stop_walk', 'stop_search', 'stop_lock', 'stop_map', 'stop_know', 'stop_build', 'stop_calm', 'stop_coffee', 'stop_back', 'stop_end'] as const;
export type SfAct = (typeof SF_ACTS)[number];
export const SF_ACT_LABELS: Record<SfAct, string> = {
  sledge_pour: 'Man giet water voor de slee', sledge_men: '172 mannen trekken het beeld', sledge_dry: 'Droog zand hoopt op', sledge_boss: 'Baas schreeuwt, berg groeit', sledge_mud: 'Te veel water, modder', sledge_slide: 'Slee glijdt', sledge_half: 'Helft van de mannen gaat weg', sledge_end: 'Gieter kijkt je aan',
  tomb_painting: 'Schildering in het graf', grains_dry: 'Doorsnede: droge korrels rollen weg', grains_wet: 'Doorsnede: water houdt korrels vast', grains_firm: 'Doorsnede: stevig zand',
  alps_march: 'Soldaten marcheren door de bergen', alps_wait: 'Wachten op de bergpas', alps_goat: 'Alarm: het is een geit', alps_count: 'Soldaten tellen', alps_who: 'Wie is die extra man?', alps_home: 'Feestelijk thuis',
  map_zoom: 'Satellietkaart: inzoomen op een plek', map_out: 'Satellietkaart: uitzoomen', map_route: 'Satellietkaart: soldaten lopen een route', map_fight: 'Satellietkaart: legers botsen',
  moai_walk: 'Stenen beeld wandelt naar je toe', moai_laugh: 'Geleerden lachen om het verhaal', moai_drag: 'Zestig man trekken het beeld, boomstammen lopen vast', moai_fallen: 'Weg vol omgevallen beelden', moai_belly: 'Van opzij: het beeld leunt naar voren', moai_ropes: 'Drie touwen, achttien mensen', moai_go: 'Beeld loopt aan de touwen', moai_fridge: 'Koelkast wiebelend verplaatsen', moai_end: 'Beeld loopt achter de geleerde langs',
  nero_dead: 'Man speelt dood op een draagbaar', nero_sing: 'Nero zingt voor een vol theater', nero_gate: 'De poort gaat op slot', nero_baby: 'Baby geboren op de tribune', nero_clap: 'Duizenden klappen op de maat', nero_wall: 'Over de muur, het hooi in', nero_drop: 'Man valt zogenaamd dood neer', nero_line: 'Rij draagbaren naar buiten', nero_end: 'Nero alleen in een leeg theater',
  pisa_lean: 'Toren zakt verder scheef, iedereen rent weg', pisa_sink: 'Halve toren zakt in de modder', pisa_taller: 'Bouwers maken één kant hoger', pisa_concrete: 'Beton onder de toren', pisa_closed: 'Toren dicht, een duif landt erop', pisa_lead: 'Loodblokken op de hoge kant', pisa_drill: 'Doorsnede: grond weghalen onder de hoge kant', pisa_back: 'Toren komt langzaam terug', pisa_photo: 'Vakantiefoto met en zonder scheve toren',
  rabbit_run: 'Napoleon rent weg voor konijnen', rabbit_party: 'Maarschalk stelt een feestje voor', rabbit_crates: 'Kisten open, honderden konijnen', rabbit_stare: 'Konijnen kijken en rennen naar hem toe', rabbit_climb: 'Eerst lachen, dan klimmen ze op hem', rabbit_flank: 'Van boven: konijnen omsingelen de groep', rabbit_coach: 'Konijnen springen in de koets', rabbit_farm: 'Tamme konijnen bij de boer', rabbit_end: 'Konijn met hoed voor een lege bak',
  emu_hat: 'Emoe pakt de hoed van een soldaat', emu_wheat: 'Honderden emoes eten het graan', emu_ask: 'Boer vraagt om een machinegeweer', emu_ambush: 'Hinderlaag, het geweer loopt vast', emu_scatter: 'Van boven: emoes rennen alle kanten op', emu_truck: 'Emoe haalt de vrachtwagen in', emu_lookout: 'Emoe op de uitkijk ziet soldaten in de struik', emu_home: 'Soldaten lopen verslagen weg', emu_medal: 'Emoe krijgt de medaille',
  lisa_grab: 'Dief haalt de Mona Lisa van de muur, bewaker slaapt', lisa_case: 'Dief schroeft de glazen kast los', lisa_door: 'Loodgieter opent de deur voor de dief', lisa_gone: 'Lege muur, bewakers snappen het niet', lisa_crowd: 'Menigte kijkt naar een lege muur', lisa_police: 'Agent ondervraagt de dief, ze zit in de koffer', lisa_sell: 'Dief biedt haar te koop aan', lisa_end: 'Menigte juicht voor de Mona Lisa',
  dance_start: 'Vrouw danst en kan niet stoppen', dance_days: 'Ze danst in de nacht door', dance_join: 'Steeds meer mensen dansen mee', dance_cure: 'Dokter schrijft meer dansen voor', dance_stage: 'Muzikanten op een podium', dance_worse: 'Heel het plein danst', dance_ban: 'Muziek verboden, ze dansen door', dance_shoes: 'Rode schoenen in de kerk', dance_end: 'Man voelt zijn voet tikken',
  xerxes_whip: 'Koning laat de zee slaan', xerxes_army: 'Leger staat voor het water', xerxes_bridge: 'Brug van boten over de zee', xerxes_storm: 'Storm breekt de brug', xerxes_lash: 'Vier mannen slaan de zee', xerxes_chains: 'Kettingen in de zee, gearresteerd', xerxes_ships: 'Heel veel schepen aan elkaar', xerxes_cross: 'Leger loopt over de zee', xerxes_end: 'De brug is weer weg',
  vasa_sink: 'Oorlogsschip zinkt voor de menigte', vasa_king: 'Koning wil het groter en sneller', vasa_guns: 'Langs twee rijen kanonnen', vasa_test: 'Dertig man rennen heen en weer over het dek', vasa_tell: 'Niemand durft het te zeggen', vasa_sail: 'Schip vertrekt, menigte juicht', vasa_down: 'Schip helt en zinkt', vasa_blame: 'Iedereen wijst naar elkaar', vasa_end: 'Schip in het museum',
  year_not: 'Nieuwjaar gaat niet door', year_broken: 'Oogstfeest in de sneeuw', year_priests: 'Priester maakt het jaar langer voor vrienden', year_idea: 'Caesar krijgt een idee', year_months: 'Steeds een extra maand', year_long: 'Moe volk in de nacht', year_new: 'Eindelijk 1 januari', year_july: 'Caesar en de maand juli', year_end: 'Weer oud en nieuw, Caesar loopt binnen',
  plato_human: 'Man houdt een kale kip omhoog', plato_says: 'Plato legt uit wat een mens is', plato_clap: 'Leerlingen klappen', plato_jar: 'Diogenes in zijn grote pot', plato_pluck: 'Diogenes plukt de kip', plato_behold: 'Hij loopt de les in met de kip', plato_stare: 'Kip en Plato kijken elkaar aan', plato_nails: 'Plato past zijn uitleg aan', plato_end: 'Kip bekijkt zijn nagels',
  cleo_bag: 'Ogen in een zak tussen bewakers', cleo_out: 'Kleine broer stuurt haar weg', cleo_caesar: 'Caesar tussen de bewakers', cleo_boat: 'Bootje in de nacht', cleo_pack: 'Ze stapt in de zak', cleo_guard: 'Bewaker vraagt wat erin zit', cleo_open: 'De zak gaat open bij Caesar', cleo_brother: 'Broer gooit zijn kroon weg', cleo_end: 'Ze zit op de troon',
  david_nose: 'Baas klaagt over de neus van David', david_block: 'Oud blok marmer', david_size: 'Beeld van vijf meter', david_dust: 'Handje marmerstof', david_climb: 'Michelangelo klimt omhoog', david_tap: 'Doet alsof hij hakt, stof valt', david_ask: 'Baas is nu tevreden', david_end: 'Inzoomen op dezelfde neus',
  potato_guard: 'Soldaten bewaken een aardappel', potato_yuck: 'Niemand wil aardappels', potato_prison: 'Hij eet ze in de gevangenis', potato_plan: 'Soldaten rond het veld', potato_wonder: 'Dorp is nieuwsgierig', potato_night: 'Bewakers gaan slapen', potato_steal: 'Dorp steelt aardappels', potato_king: 'Koning met aardappelbloem', potato_end: 'Bak friet',
  bear_in: 'Student komt binnen met een beer', bear_dog: 'Geen honden toegestaan', bear_rule: 'Hij leest de regels', bear_walk: 'Hij laat de beer uit', bear_search: 'Professoren zoeken in het boek', bear_ask: 'Waar is die beer voor', bear_class: 'Beer in de klas', bear_end: 'Beer met afstudeerhoed',
  island_drop: 'Palmboom valt op het dek, het schip wordt een jungle', island_hunt: 'Vliegtuigen jagen op schepen', island_slow: 'Schildpad haalt het schip in', island_steal: 'Matrozen dragen palmen weg, boos aapje', island_tie: 'Kanon, mast en romp worden vermomd', island_silly: 'Aapje pikt de pet van de kapitein', island_above: 'Omhoog naar het vliegtuig: overal eilanden', island_rule: 'Een eiland dat vaart valt op', island_freeze: 'Stokstijf op het dek, iemand moet niezen', island_night: 'Eiland vaart weg in de nacht', island_new: 'Piloot zoekt het eiland op zijn kaart', island_end: 'Eiland zwaait in Australië, weer een palmboom',
  ice_drop: 'Blok ijs valt in de woestijn, kameel schrikt', ice_dome: 'IJskoepel gaat open, vol ijs', ice_pour: 'Man giet water in de nacht, kameel lacht hem uit', ice_deep: 'Een diep bad vol water', ice_bath: 'Kameel ligt in bad', ice_cloud: 'Wolk komt binnen, daarna een plas', ice_space: 'Warmte schiet omhoog de ruimte in', ice_blanket: 'Wolk houdt de warmte vast en wordt weggeblazen', ice_freeze: 'Water bevriest, tong van de kameel zit vast', ice_wall: 'Reusachtige muur geeft schaduw, laag op laag ijs', ice_store: 'Blokken ijs de koepel in', ice_end: 'IJs verkopen in de zomer, kameel met lepel',
  balls_pump: 'Man pompt balletjes in een gezonken schip', balls_sink: 'Schip vol schapen zinkt, schapen in reddingsringen', balls_tap: 'Pluizig water uit de kraan', balls_crane: 'Hijskraan trekt het schip in twee stukken', balls_case: 'Uitvinder komt met een zak balletjes', balls_rage: 'Havenbaas wordt paars van woede', balls_days: 'Dag en nacht pompen, iedereen lacht', balls_cut: 'Doorsnede: balletjes drijven omhoog in het schip', balls_shake: 'De zee begint te borrelen', balls_rise: 'Het schip komt boven, iedereen juicht', balls_hug: 'Baas omhelst de uitvinder', balls_patent: 'Patentkantoor zegt nee', balls_duck: 'Stripboek met een eend die hetzelfde deed', balls_end: 'Eend staat naast de pompende man', hotel_up: 'Hotel gaat omhoog met een gast voor het raam', hotel_mud: 'Mensen zakken weg in de modder', hotel_street: 'De straat wordt twee meter opgehoogd', hotel_hole: 'Het hotel staat in een kuil', hotel_rage: 'Eigenaar wordt paars: hotel slopen?', hotel_hero: 'Jonge man heeft een plan, sst', hotel_screws: 'Schroeven onder het hotel', hotel_turn: 'Fluitje en iedereen draait tegelijk', hotel_tilt: 'Hotel staat scheef en scheurt', hotel_soup: 'Gasten eten rustig soep', hotel_steps: 'De trap wordt elke dag steiler', hotel_window: 'Het raam zit opeens ver boven zijn hoofd', hotel_city: 'De hele straat gaat omhoog', hotel_end: 'Gast kijkt omlaag en ziet de mannen', rope_cut: 'Man laat het touw van zijn eigen lift doorhakken', rope_snap: 'Lift met kisten stort neer', rope_stairs: 'Rijk woont beneden, oma sjouwt naar boven', rope_thick: 'Nog dikker touw knapt ook', rope_bed: 'Man in de beddenfabriek krijgt een idee', rope_spring: 'Veer van de wagen op de lift, baas wordt paars', rope_secret: 'Van dichtbij: de veer klapt in de tanden', rope_nobody: 'Niemand durft een ritje', rope_show: 'Hij gaat omhoog boven het publiek', rope_axe: 'De bijl valt', rope_fall: 'Het publiek gilt', rope_stop: 'De lift stopt meteen', rope_sky: 'Wolkenkrabbers schieten omhoog', rope_end: 'Lift van nu met zijn naam op de vloer', elly_march: 'Eenentwintig olifanten lopen over de brug', elly_scared: 'Niemand durft als eerste', elly_worst: 'Van dichtbij: rotte draad in de kabel', elly_wire: 'Oplichter verkoopt staaldraad', elly_swap: 'Goede draad wordt verwisseld voor rotte', elly_late: 'De rotte draad hangt er al in', elly_sums: 'Bouwer wordt paars, rekent en lacht', elly_six: 'Zes gewichten: zes keer zo sterk', elly_four: 'Twee gewichten vallen weg, vier blijven', elly_circus: 'Circusbaas heeft een idee', elly_step: 'De eerste olifantenpoot op de brug', elly_hold: 'De brug houdt, olifanten dansen', elly_today: "Auto's van nu op de brug", elly_end: 'Toeristen kijken omhoog en schrikken',
  crash_hook: 'Rode auto rijdt tegen de muur, neus vouwt op', crash_race: 'Twee autobouwers met hun auto', crash_steel: 'De stalen auto van dichtbij', crash_hammer: 'Hamer op de stalen auto, geen kras', crash_soft: 'Hand duwt een deuk in de zachte neus', crash_dent: 'Baas wordt paars om de deuk', crash_paper: 'Krant lacht om de koekjesauto, rij bij de stalen auto', crash_egg: 'Twee eieren met een gezicht, een per auto', crash_hard: 'Stalen auto knalt op de muur en veert terug', crash_cheer: 'Stalen auto is heel, iedereen juicht', crash_yolk: 'Deur open: het ei is stuk', crash_fold: 'Zachte auto knalt op de muur en vouwt op', crash_alive: 'Deur open: het ei is heel', crash_why: 'Harde auto stopt, het ei vliegt naar voren', crash_slow: 'Zachte neus vouwt langzaam op, veilige kooi licht op', crash_today: 'Jij aait je gedeukte auto', stop_never: 'Oma wacht bij een lege bushalte, slak op de weg', stop_fake: 'Dienstregeling waar overal nooit staat', stop_house: 'Het verzorgingshuis achter de halte', stop_forget: 'Oude mensen in de woonkamer zijn het kwijt', stop_wake: 'Oma schrikt wakker in bed', stop_sixty: 'Foto van twee kinderen, die nu zestig zijn', stop_walk: 'Oma loopt in de nacht naar buiten', stop_search: 'Politie zoekt met zaklampen in de stad', stop_lock: 'Oma voor een deur met een slot', stop_map: 'Kaart waarop alle routes naar een bushalte gaan', stop_know: 'Oma herkent het haltebord', stop_build: 'Het haltebord wordt geplaatst voor het huis', stop_calm: 'Oma zit rustig op het bankje, vogel erbij', stop_coffee: 'Verzorger komt naast oma zitten met koffie', stop_back: 'Oma en verzorger lopen samen naar binnen', stop_end: 'Lege halte in de nacht, oma zwaait uit de deur',
  dog_bark: 'Hond blaft vanachter het raam naar de postbode', dog_annoyed: 'Baasje met handen op de oren, hond blaft', dog_eyes: 'Heel dicht op de ogen van de hond', dog_stranger: 'Postbode als enge reus in het donker', dog_leaves: 'Postbode loopt weg, hond kijkt trots', dog_won: 'Hond met medaille en confetti', dog_again: 'Postbode komt en vlucht, steeds opnieuw', dog_score: 'Scorebord: hond 2.000, postbode 0', dog_truth: 'Postbode haalt zijn schouders op', dog_sunday: 'Zondag: hond kijkt uit het raam, niemand', dog_guard: 'Hond slaapt bij de voordeur', dog_hug: 'Baasje aait de hond', dog_ready: 'Hond op de bank spitst zijn oren', dog_sock: 'Hond sluipt weg met een sok, speelgoed ligt overal', dog_stink: 'Schone sok en stinksok, hond kiest', dog_newtoy: 'Nieuw speeltje, hond kiest de sok', dog_nose: 'Neus in de lucht vol geur', dog_scan: 'Hond in de hersenscanner', dog_brain: 'Scherm: vreemde, andere hond, zijn mens', dog_glow: 'Hersenen lichten op', dog_leave: 'Baasje gaat weg, deur dicht', dog_search: 'Hond loopt alleen door het huis', dog_basket: 'Hond graaft in de wasmand', dog_chin: 'Hond ligt met zijn kin op de sok', dog_key: 'Deur gaat open, sok valt', dog_got: 'Baasje knuffelt de hond', dog_missing: 'Baasje mist een sok, hond heeft hem', dog_door: 'Hond gaat bij de voordeur zitten', dog_clock: 'Hond kijkt naar de klok', dog_full: 'Ochtend: huis vol geur van baasje', dog_fade: 'Geur verdwijnt met de uren', dog_tell: 'Hond ruikt dat het tijd is', dog_cars: "Auto's rijden voorbij", dog_yours: 'Jouw auto komt eraan', dog_late: 'Avond: hond wacht bij de deur', dog_bowl: 'Volle bak, hond eet niet', dog_past: "Avond: auto's rijden voorbij", dog_down: 'Hond gaat voor de deur liggen', dog_stop: 'Er stopt een auto, oren omhoog', dog_home: 'Baasje thuis, hond springt', dog_time: 'Hond wacht, de klok draait',
};
export const SF_AREA_COLORS = ['red', 'blue', 'green', 'yellow'] as const;

export const SF_CAMERA_LABELS: Record<SfCamera, string> = { static: 'Stil', zoom_in: 'Inzoomen', zoom_out: 'Uitzoomen', pan_left: 'Naar links', pan_right: 'Naar rechts', shake: 'Schudden', close_up: 'Dichtbij' };
export const SF_SFX_LABELS: Record<SfSfx, string> = { none: 'Geen', pop: 'Plop', whoosh: 'Woesj', boing: 'Boing', splash: 'Plons', thud: 'Bons', bell: 'Klok', drum: 'Trom', sting: 'Schrikeffect' };

/** Frames per second the cartoon is drawn at ("on twos", like classic cartoons): every picture is shown exactly twice in the finished video of 30 fps. */
/** Every picture of the video is drawn: half of them looked like shaking. */
export const SF_FPS = 30;
export const SF_WIDTH = 1080;
export const SF_HEIGHT = 1920;
export const SF_MIN_SEC = 30;
export const SF_MAX_SEC = 58;
export const SF_MIN_IDEAS = 10;
export const SF_MIN_HOOKS = 10;
export const SF_MIN_SOURCES = 3;
/** A trial order uses at most this many pictures per Short. */
export const SF_MAX_PICTURES = 3;
export const SF_UPLOAD_NOTE = 'YouTube-upload vereist nog Google OAuth.';
export const SF_NO_GUARANTEE = 'Dit is een scenario op basis van huidige gegevens en geen garantie.';

export const SF_LANGUAGES = ['nl', 'en'] as const;
export type SfLanguage = (typeof SF_LANGUAGES)[number];

export interface SfFigure {
  role: SfRole;
  expression: SfExpression;
  action: SfAction;
  side: 'left' | 'center' | 'right';
  prop: SfProp;
}

export interface SfScene {
  /** Spoken line; the subtitles are made from it. */
  line: string;
  /** Short text on screen. */
  text: string;
  /** What the cartoon figures do, in words. */
  visual: string;
  setting: SfSetting;
  /** Only for the setting map: the places of the route, in order. */
  places?: SfPlace[];
  /** An acted 3D scene, only drawn in the look depth; setting and figures are the picture for the other looks. */
  act?: SfAct;
  /** Countries that light up on a satellite map, by the English name in public/map/areas.json. */
  areas?: SfArea[];
  /** A big number that runs along with the scene. */
  counter?: SfCounter;
  figures: SfFigure[];
  camera: SfCamera;
  sfx: SfSfx;
  /** Set once the voice-over (or its estimate) is known; a whole number of frames. */
  durationSec?: number;
  voiceSha?: string;
  /** A background from the Asset Library; the figures are always drawn by the app, so they stay the same. */
  picture?: SfPicture;
}

export interface SfArea {
  name: string;
  color: (typeof SF_AREA_COLORS)[number];
}
export interface SfCounter {
  from: number;
  to: number;
  label: string;
}
export interface SfPlace {
  name: string;
  lat: number;
  lon: number;
}

export interface SfPicture {
  assetId: string;
  sha256: string;
  name: string;
}

/** How the first scene looks; the spoken line is always the chosen hook. */
export type SfOpening = Pick<SfScene, 'text' | 'visual' | 'setting' | 'places' | 'act' | 'areas' | 'counter' | 'figures' | 'camera' | 'sfx'>;

/** The look of the channel. Every order keeps the version it was made with. */
export interface StyleBible {
  palette: { dark: string; white: string; main: string; accent: string };
  lineWidth: number;
  characters: string;
  expressions: string;
  animations: string;
  font: string;
  captions: string;
  camera: string;
  intro: string;
  outro: string;
}

export const STYLE_BIBLE_DEFAULT: StyleBible = {
  palette: { dark: '#07070c', white: '#ffffff', main: '#ffd60a', accent: '#2f8cff' },
  lineWidth: 9,
  characters: 'Round heads, thick black outlines, big expressive eyes, historical clothes, always a yellow scarf.',
  expressions: 'Exaggerated: huge shocked eyes, smug half-closed eyes, angry slanted brows, dizzy crosses.',
  animations: 'Bouncy and fast: jump, panic, fall, dance. Every scene moves within the first half second.',
  font: 'Sora, extra bold, capitals for the headline',
  captions: 'White with a black outline, at most two lines, always above the lower safe margin.',
  camera: 'Quick zooms, short pans and a shake on impact. A small punch-in on every cut.',
  intro: 'No logo, no greeting. The hook starts in the first frame.',
  outro: 'Payoff first, then one short question to the viewer.',
};

export const SF_CRITERIA = ['curiosity', 'clarity', 'humor', 'emotion', 'visual', 'worldwide', 'searchInterest', 'reliability', 'shortFit', 'retention', 'comments', 'shares', 'series', 'timeless', 'competition', 'copyrightRisk', 'monetizationRisk'] as const;
export type SfCriterion = (typeof SF_CRITERIA)[number];
export const SF_CRITERION_LABELS: Record<SfCriterion, string> = {
  curiosity: 'Nieuwsgierig', clarity: 'Duidelijk', humor: 'Humor', emotion: 'Emotie', visual: 'Beeld', worldwide: 'Wereldwijd', searchInterest: 'Zoekinteresse', reliability: 'Betrouwbaar', shortFit: 'Past in Short',
  retention: 'Blijft kijken', comments: 'Reacties', shares: 'Delen', series: 'Serie', timeless: 'Tijdloos', competition: 'Concurrentie', copyrightRisk: 'Rechtenrisico', monetizationRisk: 'Monetization-risico',
};
/** For these a low score is good. */
export const SF_RISKS: readonly SfCriterion[] = ['competition', 'copyrightRisk', 'monetizationRisk'];

export const SF_HOOK_CRITERIA = ['clarity', 'curiosity', 'emotion', 'humor', 'speed', 'international', 'relevance'] as const;
export type SfHookCriterion = (typeof SF_HOOK_CRITERIA)[number];
export const SF_HOOK_LABELS: Record<SfHookCriterion, string> = { clarity: 'duidelijk', curiosity: 'nieuwsgierig', emotion: 'emotie', humor: 'humor', speed: 'snel', international: 'internationaal', relevance: 'relevant' };

export interface SfIdea {
  id: string;
  title: string;
  angle: string;
  /** 1–5 each; for the risks (SF_RISKS) 1 is low (good). Orders from before December 2026 have fewer. */
  scores: Record<SfCriterion, number>;
  /** Worked out by the app from the scores, 0–100. */
  total: number;
  /** 1-based numbers in run.sources. */
  sources: number[];
  selected?: boolean;
  used?: boolean;
  /** Why it could not be chosen. */
  rejected?: string;
  /** What the extra search for this story found. */
  notes?: string;
}

export interface SfSource {
  title: string;
  url: string;
  quote?: string;
  /** From the web address only; you still judge the page yourself. */
  strength: 'strong' | 'reference' | 'check';
}

export interface SfHook {
  text: string;
  score: number;
  why: string;
  scores?: Record<SfHookCriterion, number>;
}

/** One statement from the script, sorted out by the fact check. */
export interface SfClaim {
  text: string;
  /** A joke is made up on purpose and never carries information. */
  kind: 'fact' | 'legend' | 'disputed' | 'joke';
  /** 1-based numbers in run.sources. */
  sources: number[];
}
export const SF_CLAIM_LABELS: Record<SfClaim['kind'], string> = { fact: 'feit', legend: 'legende', disputed: 'omstreden', joke: 'grap' };

/** One ingredient of the video and whether it may be published. */
export interface SfRight {
  what: string;
  origin: string;
  licence: string;
  ok: boolean;
  note?: string;
  url?: string;
  /** Must be named in the description (CC BY). */
  credit?: string;
}

/** Public videos about the same subject, as YouTube reports them. Only to see what works; nothing is copied. */
export interface SfMarketVideo {
  id: string;
  title: string;
  channel: string;
  views: number;
  publishedAt: string;
  seconds?: number;
}
export interface SfMarket {
  query: string;
  videos: SfMarketVideo[];
  origin: Extract<DataOrigin, 'external' | 'demo'>;
  at: string;
}

/** A Short next to the other Shorts of the same channel: times = views compared with the usual number of that channel. */
export interface SfOutlier extends SfMarketVideo {
  times: number;
}
/** What separates hits from flops on channels like yours. Big channels do not win here by being big. */
export interface SfStudy {
  best: SfOutlier[];
  worst: SfOutlier[];
  channels: number;
  shorts: number;
  at: string;
}
/** The three series that are tested against each other, all under one promise: unbelievable old stories, told as comedy. */
export const SF_SERIES = { history: 'Echt gebeurd', myth: 'Mythen', survival: 'Overleven' } as const;
export type SfSeries = keyof typeof SF_SERIES;
export interface SfSeriesScore {
  series: SfSeries;
  /** Shorts with a number from YouTube Studio. */
  count: number;
  stayed?: number;
  /** Average part of the Short that was watched, in percent. */
  watched?: number;
  verdict: 'testing' | 'best' | 'go_on' | 'pause';
}
/** One of your own Shorts. stayed and avgSec are read by you in YouTube Studio: the public numbers do not have them. */
export interface SfOwnVideo {
  id?: string;
  title: string;
  views: number;
  likes?: number;
  comments?: number;
  publishedAt: string;
  seconds?: number;
  /** Percentage that kept watching instead of swiping away. */
  stayed?: number;
  avgSec?: number;
  series?: SfSeries;
  /** Where viewers are lost, worked out from the two numbers. */
  lost?: 'opening' | 'middle' | 'nowhere';
  /** The first sentence, when this app made the Short. */
  hook?: string;
}
export interface SfLessons {
  study?: SfStudy;
  own: SfOwnVideo[];
  series: SfSeriesScore[];
  rules: { rule: string; proof: string }[];
  /** How very big Shorts are built, with where it was seen. */
  build?: { rule: string; proof: string }[];
  /** The five growth prompts, as every order uses them. Absent while an older API still runs. */
  prompts?: { name: string; does: string }[];
  /** False without a YouTube key or in Demo Mode. */
  canRead: boolean;
}

/** What the strict viewer scores from 1 to 5 before anything is spoken or drawn. */
export const SF_GRIP_CRITERIA = ['clarity', 'hook', 'stakes', 'tension', 'humor', 'payoff'] as const;
export type SfGripCriterion = (typeof SF_GRIP_CRITERIA)[number];
export const SF_GRIP_LABELS: Record<SfGripCriterion, string> = { clarity: 'Te begrijpen', hook: 'Eerste zin', stakes: 'Meeleven', tension: 'Spanning', humor: 'Humor', payoff: 'Verrassing' };

/** Whether the story holds a viewer. A model's opinion before publishing, never a measured number. */
export interface SfGrip {
  /** weak = judged, one rewrite still to come; failed = the judge gave no usable answer. */
  state: 'todo' | 'weak' | 'done' | 'failed';
  /** A new script: one rewrite is allowed. A part you made again yourself is only judged. */
  fresh?: boolean;
  score?: number;
  scores?: Record<SfGripCriterion, number>;
  /** 1-based scene where this viewer would swipe away; empty = stays until the end. */
  leaveAt?: number;
  why?: string;
  fixes?: string[];
  /** Score of the first version when it was rewritten. */
  before?: number;
  /** What this viewer understood, in one sentence. Not what you meant? Then it is not clear. */
  retell?: string;
  rewritten?: boolean;
}

export interface SfTempo {
  /** Picked by you; empty = the app works it out. */
  chosen?: number;
  /** 1 = as spoken. */
  factor: number;
  /** Words a second in the finished video, before and after. */
  from: number;
  to: number;
}
export const SF_TEMPOS = [1, 1.1, 1.2, 1.3] as const;

/** Whether a Short has to be faster. spokenSec is the voice itself, pauseSec all pauses between the lines. Never slower, and never under the minimum length. */
export function tempoFor(words: number, spokenSec: number, pauseSec: number, language: SfLanguage, chosen?: number): SfTempo {
  const total = spokenSec + pauseSec;
  const from = total > 0 ? words / total : 0;
  const wanted = from ? Math.min(1.3, (language === 'nl' ? 3.3 : 3.7) / from, Math.max(1, total / SF_MIN_SEC)) : 1;
  // Below four percent nobody hears the difference.
  const factor = chosen ?? (wanted < 1.04 ? 1 : Math.round(wanted * 100) / 100);
  return { ...(chosen ? { chosen } : {}), factor, from, to: from * factor };
}

export interface SfCheck {
  id: string;
  label: string;
  state: 'ok' | 'warn' | 'fail' | 'todo';
  detail: string;
}

export type SfRenderState = 'waiting' | 'needed' | 'rendering' | 'done' | 'failed';

export interface SfShort {
  id: string;
  ideaId: string;
  angle: string;
  titles: string[];
  titleIndex: number;
  hooks: SfHook[];
  hookIndex: number;
  scenes: SfScene[];
  descriptions: string[];
  hashtags: string[];
  thumbnailText: string;
  thumbnailTexts?: string[];
  /** One cover per title, in the same order: together they make one promise. */
  covers?: { text: string; picture: string }[];
  openings?: SfOpening[];
  openingIndex?: number;
  endings?: SfScene[];
  endingIndex?: number;
  seoScore: number;
  retentionScore: number;
  scoreWhy: string;
  why: string;
  sources: number[];
  /** What the writer made up for the story: the hero, a sidekick, their goal. The fact check still judges it. */
  invented?: string[];
  /** The story behind the script; a scene that is made again keeps to it. */
  plan?: { hero: string; want: string; stakes: string; question: string; runningJoke: string; payoff: string };
  /** The story as told before it became scenes, and what the test audience missed in it. */
  story?: { text: string; told: number; remarks: string[] };
  /** How much faster the voice plays; worked out after speaking, or picked by you. */
  tempo?: SfTempo;
  /** The drawing style; Shorts from before this choice are 'night'. */
  look?: SfLook;
  /** Stopped before the paid voice because the story is too weak. false: you had it spoken anyway. */
  held?: boolean;
  /** The strict viewer; empty in a test order and in Shorts from before this check. */
  grip?: SfGrip;
  /** What a viewer who saw only the first second thought of the opening, 1 to 5. An opinion, not a measurement. */
  stop?: { score: number; why: string };
  facts: { /** Wrong lines were rewritten once. */ corrected?: boolean; state: 'todo' | 'ok' | 'issues'; issues: string[]; claims?: SfClaim[]; strongest?: number; summary?: string };
  voice: { state: 'todo' | 'done' | 'off' | 'failed'; provider?: string; detail: string; testOnly?: boolean };
  /** Own rhythm when empty. */
  music?: SfPicture;
  captions: SubtitleCue[];
  render: { state: SfRenderState; assetId?: string; subtitlesId?: string; posterId?: string; durationSec?: number; error?: string; at?: string };
  /** Earlier renders of this Short; nothing is thrown away. */
  earlier: string[];
  checks: SfCheck[];
  review: 'pending' | 'approved' | 'rejected';
  libraryAssetId?: string;
  /** Checks only a person can do, ticked by you (check ids). */
  confirmed?: string[];
  rights?: SfRight[];
  /** Points YouTube looks at for monetization. Never a promise. */
  policy?: SfCheck[];
  /** AI backgrounds were made (or tried) once; more only when you ask. */
  pictured?: boolean;
  /** The concept in YouTube Studio → Goedkeuring. */
  releaseId?: string;
  warnings: string[];
  version: number;
}

export const SF_STEPS = ['research', 'ideas', 'scripts', 'check', 'voice', 'render', 'review'] as const;
export type SfStep = (typeof SF_STEPS)[number];
export const SF_STEP_LABELS: Record<SfStep, string> = { research: 'Research', ideas: 'Ideeën', scripts: 'Scripts en scènes', check: 'Feitencheck', voice: 'Stem', render: 'Montage', review: 'Jouw keuring' };

export type SfStatus = 'clarify' | 'awaiting_approval' | 'running' | 'render' | 'review' | 'done' | 'stopped' | 'failed';

export interface SfEstimate {
  /** US dollars; 0 for a test run. */
  low: number;
  high: number;
  limit?: number;
  lines: { label: string; usd: number }[];
  warnings: string[];
  /** Middle estimate per Short, shared costs split. */
  perShort?: number[];
  dayLimit?: number;
  /** What is left of the day limit (or the month limit when that is less). */
  left?: number;
  eurPerUsd?: number;
}

export interface SfRun {
  id: string;
  order: string;
  topic: string;
  count: number;
  language: SfLanguage;
  /** Test run: built-in example text, no model, no web search, no costs. Always labelled DEMO DATA. */
  test: boolean;
  /** "Test met één Short": real research and services, one Short, at most three pictures. Unlocks orders for more. */
  pilot?: boolean;
  /** Cost mode of this order; empty = the general setting. */
  mode?: ProductionMode;
  /** What you asked for, before the cost mode made it smaller. */
  wanted?: { count: number; pictures: number };
  /** Times this order was started again after a mistake. */
  retries?: number;
  /** The voice the costs were worked out for; another paid voice is never used without a new estimate. */
  voiceId?: string;
  /** AI backgrounds per Short, 0 = everything drawn by the app. */
  pictures?: number;
  market?: SfMarket;
  /** What does well now in funny history Shorts, whatever the subject. */
  trends?: SfMarket;
  /** Your own Shorts with their public numbers at that moment. */
  own?: { videos: SfOwnVideo[]; at: string };
  study?: SfStudy;
  style?: StyleBible;
  useVoice: boolean;
  status: SfStatus;
  step: SfStep;
  question?: string;
  approvalId?: string;
  researchId?: string;
  sources: SfSource[];
  ideas: SfIdea[];
  shorts: SfShort[];
  estimate: SfEstimate;
  error?: string;
  /** What the model really cost so far, from the usage log. */
  costUsd?: number;
  /** Which background work is going on right now. */
  busy?: string;
  /** What making a part again would cost in dollars, for the confirmation. */
  redoUsd?: Partial<Record<SfPart | 'line' | 'picture', number>>;
  log: { at: string; text: string }[];
  origin: DataOrigin;
  createdAt: string;
  updatedAt: string;
}

/** Whether an order for more than one Short may start: only after a successful "Test met één Short". */
export interface SfGate {
  open: boolean;
  detail: string;
}

export const SF_PARTS = ['hook', 'title', 'voice', 'scene', 'short'] as const;
export type SfPart = (typeof SF_PARTS)[number];

export interface SfConnector {
  id: 'model' | 'voice' | 'ffmpeg' | 'images' | 'stock' | 'music' | 'upload';
  label: string;
  state: 'ready' | 'test_only' | 'missing' | 'off';
  detail: string;
  paid: 'free' | 'paid' | 'mixed';
}

/** Caption lines the dashboard drew, with the size of each picture so the app can check it stays inside the frame. */
export type SfLayer = Pick<RenderLayer, 'sha256' | 'x' | 'y'> & { start: number; end: number; width: number; height: number };

const roundFrame = (s: number) => Math.max(1, Math.round(s * SF_FPS)) / SF_FPS;

/** Spoken length without a voice: about 2.7 words a second plus a breath. */
export function estimateLineSec(line: string): number {
  return roundFrame(Math.max(1.2, line.split(/\s+/).filter(Boolean).length / 2.7 + 0.25));
}

export const toFrames = roundFrame;

/** Short subtitle lines from the spoken text, timed inside each scene by their share of the letters. */
export function captionsFor(scenes: Pick<SfScene, 'line' | 'durationSec'>[], maxChars = 19): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let at = 0;
  for (const s of scenes) {
    const dur = s.durationSec ?? estimateLineSec(s.line);
    const parts: string[] = [];
    let cur = '';
    for (const w of s.line.split(/\s+/).filter(Boolean)) {
      if (cur && `${cur} ${w}`.length > maxChars) {
        parts.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
      if (/[.!?]$/.test(w)) {
        parts.push(cur);
        cur = '';
      }
    }
    if (cur) parts.push(cur);
    const total = parts.reduce((n, p) => n + p.length, 0) || 1;
    let t = at;
    for (const p of parts) {
      const len = (p.length / total) * dur;
      cues.push({ start: Math.round(t * 1000) / 1000, end: Math.round((t + len) * 1000) / 1000, text: p });
      t += len;
    }
    at += dur;
  }
  return cues;
}

export const shortDuration = (scenes: Pick<SfScene, 'line' | 'durationSec'>[]) => scenes.reduce((n, s) => n + (s.durationSec ?? estimateLineSec(s.line)), 0);


/** Points only a person can judge; you tick them after watching. */
export const SF_CONFIRM = { pronunciation: 'Ik heb geluisterd: de uitspraak klopt', watermark: 'Ik zie geen watermerk of vreemde tekst in het beeld', facts: 'Ik heb de bronnen en opmerkingen nagelezen', humor: 'De humor is van onszelf', explanation: 'Er zit eigen uitleg in' } as const;
export type SfConfirm = keyof typeof SF_CONFIRM;

/** The lines at the end of every Short. Each rests on the checks named here; "Approval vereist" always follows. */
export const SF_REPORT = [
  { id: 'production', ok: 'Productie geslaagd', no: 'Productie nog niet in orde', checks: ['aspect', 'length', 'bounds', 'assets', 'watermark'] },
  { id: 'history', ok: 'Historische controle geslaagd', no: 'Historische controle nog niet klaar', checks: ['sources', 'facts'] },
  { id: 'audio', ok: 'Audio geslaagd', no: 'Audio nog niet in orde', checks: ['voice', 'silence', 'pronunciation'] },
  { id: 'captions', ok: 'Ondertitels geslaagd', no: 'Ondertitels nog niet in orde', checks: ['captions', 'readable'] },
  { id: 'rights', ok: 'Rechtencontrole geslaagd', no: 'Rechten nog niet rond', checks: ['rights'] },
  { id: 'metadata', ok: 'YouTube-metadata geslaagd', no: 'YouTube-metadata nog niet in orde', checks: ['language', 'metadata', 'opening', 'payoff'] },
  { id: 'cost', ok: 'Kostencontrole geslaagd', no: 'Kosten nog niet in orde', checks: ['cost'] },
] as const;

export interface SfReportLine {
  id: string;
  label: string;
  ok: boolean;
  why: string[];
}

/** Only checks that are really done and passed count; "not checked" is never a pass. */
export function shortReport(s: Pick<SfShort, 'checks'>): SfReportLine[] {
  return SF_REPORT.map((l) => {
    const open = l.checks.map((id) => s.checks.find((c) => c.id === id) ?? { id, label: id, state: 'todo' as const, detail: 'Nog niet gecontroleerd.' }).filter((c) => c.state !== 'ok');
    return { id: l.id, label: open.length ? l.no : l.ok, ok: !open.length, why: open.map((c) => `${c.label}: ${c.detail}`) };
  });
}

/** What to look at once the video is public. */
export const SF_ANALYTICS_PLAN = [
  { when: 'Na 24 uur', what: 'Weergaven en hoeveel mensen niet doorswipen: werkt de hook?' },
  { when: 'Na 7 dagen', what: 'Kijktijd, retentie per scène, likes, reacties en shares: welke scène is het sterkst, waar haken kijkers af?' },
  { when: 'Na 28 dagen', what: 'Nieuwe abonnees en zoekverkeer: is dit onderwerp een serie waard?' },
] as const;

/** Less than half a cent is not "free", so it is never shown as €0,00. */
export const eur = (usd: number, rate = EUR_PER_USD): string => (usd > 0 && usd * rate < 0.005 ? '< €0,01' : `€${(usd * rate).toFixed(2).replace('.', ',')}`);
