import { SF_CRITERIA, SF_HOOK_CRITERIA, type SfClaim, type SfFigure, type SfHook, type SfIdea, type SfOpening, type SfScene, type SfSource } from '@sbos/types';

/**
 * The test order: ready-made English example text (DEMO DATA), so the whole workflow can be tried without a model, a
 * web search or costs. The events are real; the pages below are where you can read about them. Nothing is looked up.
 */
type Fig = [SfFigure['role'], SfFigure['expression'], SfFigure['action'], SfFigure['side'], SfFigure['prop']?];
const look = (text: string, visual: string, setting: SfScene['setting'], camera: SfScene['camera'], sfx: SfScene['sfx'], ...figs: Fig[]): SfOpening => ({
  text,
  visual,
  setting,
  camera,
  sfx,
  figures: figs.map(([role, expression, action, side, prop]) => ({ role, expression, action, side, prop: prop ?? 'none' })),
});
const scene = (line: string, ...l: Parameters<typeof look>): SfScene => ({ line, ...look(...l) });
/** Scores in the order of SF_HOOK_CRITERIA: clarity, curiosity, emotion, humor, speed, international, relevance. */
const hook = (text: string, why: string, s: number[]): Omit<SfHook, 'score'> => ({ text, why, scores: Object.fromEntries(SF_HOOK_CRITERIA.map((c, i) => [c, s[i]])) as SfHook['scores'] });

export interface DemoShort {
  titles: string[];
  hooks: Omit<SfHook, 'score'>[];
  openings: SfOpening[];
  /** Everything between the hook and the ending. */
  scenes: SfScene[];
  endings: SfScene[];
  descriptions: string[];
  hashtags: string[];
  thumbnailTexts: string[];
  why: string;
  sources: number[];
  claims: SfClaim[];
  summary: string;
}

const wiki = (title: string, page: string): SfSource => ({ title: `${title} (Wikipedia)`, url: `https://en.wikipedia.org/wiki/${page}`, strength: 'reference' });
export const DEMO_SOURCES: SfSource[] = [
  wiki('War of the Bucket', 'War_of_the_Bucket'),
  wiki('Battle of Zappolino', 'Battle_of_Zappolino'),
  wiki('La secchia rapita', 'La_secchia_rapita'),
  wiki('Cadaver Synod', 'Cadaver_Synod'),
  wiki('Pope Formosus', 'Pope_Formosus'),
  { title: 'Catholic Encyclopedia: Pope Formosus', url: 'https://www.newadvent.org/cathen/06139b.htm', strength: 'check' },
  wiki('Animal trial', 'Animal_trial'),
  wiki('Basilisk', 'Basilisk'),
  { title: 'E. P. Evans, The Criminal Prosecution and Capital Punishment of Animals (Project Gutenberg)', url: 'https://www.gutenberg.org/ebooks/43286', strength: 'check' },
  wiki('Erfurt latrine disaster', 'Erfurt_latrine_disaster'),
  wiki('Henry VI, Holy Roman Emperor', 'Henry_VI,_Holy_Roman_Emperor'),
  wiki('Louis III, Landgrave of Thuringia', 'Louis_III,_Landgrave_of_Thuringia'),
];

export const DEMO_SHORTS: DemoShort[] = [
  {
    titles: ['They Won a War and Took a Bucket', 'The War of the Bucket Was Real', '1325: The Silliest War Trophy Ever', 'Why Does This City Guard a Bucket?', 'This Bucket Survived a War'],
    hooks: [
      hook('They won a war, and the prize was a wooden bucket.', 'Groot en klein in één zin: meteen duidelijk wat er vreemd is.', [5, 5, 4, 5, 5, 5, 5]),
      hook('This old bucket is a trophy from a real war.', 'Helder en waar, iets minder grappig.', [5, 4, 3, 4, 5, 5, 5]),
      hook('Imagine winning a battle and stealing a bucket.', 'Zet de kijker zelf in de scène.', [5, 4, 3, 5, 5, 5, 4]),
      hook('Two cities. Thousands of soldiers. One bucket.', 'Kort ritme, maar nog weinig uitleg.', [4, 5, 3, 4, 5, 5, 5]),
      hook('Why does a city in Italy guard a bucket?', 'Een vraag met een concreet raadsel.', [5, 4, 2, 3, 5, 5, 5]),
      hook('The worst souvenir in history came from a war.', 'Nieuwsgierig, maar het voorwerp ontbreekt.', [4, 4, 3, 4, 5, 5, 4]),
      hook('Nobody steals a bucket. Except this army.', 'Grappig, vraagt iets meer nadenken.', [4, 4, 3, 5, 5, 5, 4]),
      hook('This army came home with the strangest prize.', 'Spanning, maar vrij algemeen.', [4, 4, 2, 3, 5, 5, 4]),
      hook('A bucket became more famous than the war.', 'Sterke gedachte, geeft de clou al weg.', [4, 3, 2, 4, 5, 5, 5]),
      hook('Would you fight a war near a bucket?', 'Speels, maar minder duidelijk.', [2, 3, 2, 4, 5, 4, 4]),
    ],
    openings: [
      look('ONE BUCKET', 'A knight proudly holds up a wooden bucket.', 'castle', 'zoom_in', 'sting', ['knight', 'smug', 'jump', 'center', 'bucket']),
      look('THE PRIZE?', 'A soldier runs off with a bucket, a merchant panics.', 'battlefield', 'shake', 'drum', ['soldier', 'happy', 'run', 'left', 'bucket'], ['merchant', 'shocked', 'panic', 'right']),
      look('WAIT, WHAT?', 'A scholar stares at a bucket in disbelief.', 'laboratory', 'zoom_in', 'pop', ['scholar', 'confused', 'think', 'center', 'bucket']),
    ],
    scenes: [
      scene('Italy, thirteen twenty-five. Bologna and Modena really hate each other.', 'ITALY, 1325', 'Two townspeople shout at each other.', 'village', 'pan_right', 'pop', ['merchant', 'angry', 'point', 'left'], ['peasant', 'angry', 'fight', 'right']),
      scene('One city supports the pope. The other supports the emperor. Dinner parties are awkward.', 'POPE OR EMPEROR?', 'A monk and a king glare at each other.', 'church', 'static', 'bell', ['monk', 'angry', 'point', 'left', 'scroll'], ['king', 'smug', 'idle', 'right']),
      scene('They fight at Zappolino. Bologna brings far more soldiers.', 'BIG ARMY', 'Soldiers charge at each other.', 'battlefield', 'shake', 'drum', ['soldier', 'angry', 'run', 'left', 'sword'], ['knight', 'scared', 'fight', 'right', 'sword']),
      scene('And still, Modena wins! Bologna runs all the way home.', 'OOPS', 'The losers run in panic, the winner dances.', 'battlefield', 'pan_left', 'whoosh', ['soldier', 'scared', 'panic', 'left'], ['knight', 'happy', 'dance', 'right']),
      scene('The winners follow them to the city gate. There they grab a bucket from a well.', 'NICE SOUVENIR', 'A soldier sneaks away with a bucket.', 'castle', 'zoom_in', 'splash', ['soldier', 'smug', 'walk', 'center', 'bucket']),
      scene('Later, people said the bucket started the whole war. That part is probably a legend.', 'LEGEND!', 'A scholar shakes his head, a jester laughs.', 'laboratory', 'static', 'boing', ['scholar', 'confused', 'think', 'left', 'book'], ['jester', 'happy', 'laugh', 'right']),
    ],
    endings: [
      scene('But Modena still keeps an old wooden bucket today. Would you give it back?', 'GIVE IT BACK?', 'The knight hugs the bucket, the merchant begs.', 'street', 'zoom_out', 'pop', ['knight', 'smug', 'idle', 'left', 'bucket'], ['merchant', 'sad', 'wave', 'right']),
      scene('The war is long over. The bucket is still winning. Which city are you with?', 'PICK A SIDE', 'Two townspeople pull at one bucket.', 'market', 'zoom_out', 'boing', ['peasant', 'angry', 'fight', 'left', 'bucket'], ['merchant', 'angry', 'point', 'right']),
    ],
    descriptions: [
      'In 1325, Modena beat Bologna and went home with a wooden bucket. The story of the silliest trophy in Italy, and the legend that grew around it.',
      'A war, a well and one very famous bucket. Would you give it back?',
      'The Battle of Zappolino in under a minute. Bucket included.',
    ],
    hashtags: ['#history', '#medieval', '#shorts', '#funnyhistory', '#italy'],
    thumbnailTexts: ['WAR PRIZE?', 'THEY TOOK THIS', 'ONE BUCKET'],
    why: 'Titel en hook noemen allebei het gekste detail: de emmer. De legende wordt in de video eerlijk rechtgezet.',
    sources: [1, 2, 3],
    claims: [
      { text: 'In 1325 won Modena de slag bij Zappolino van Bologna.', kind: 'fact', sources: [1, 2] },
      { text: 'De winnaars namen een emmer mee uit een put.', kind: 'disputed', sources: [1, 2] },
      { text: 'De emmer was de reden van de oorlog.', kind: 'legend', sources: [1, 3] },
    ],
    summary: 'Voorbeeld: de slag is goed beschreven; de emmer als oorzaak is een later verhaal.',
  },
  {
    titles: ['The Dead Pope Who Went to Court', '897: A Trial Against a Body', 'The Strangest Trial in History', 'Guilty! (He Was Already Dead)', 'They Put a Dead Pope on Trial'],
    hooks: [
      hook('This man went on trial. Small problem: he was already dead.', 'De omslag in de tweede zin maakt meteen nieuwsgierig.', [5, 5, 5, 5, 5, 5, 5]),
      hook('How do you defend yourself when you are dead?', 'Een vraag waar iedereen het antwoord op wil.', [5, 5, 4, 5, 5, 5, 4]),
      hook('Rome once put a dead pope in court.', 'Heel duidelijk, met minder grap.', [5, 5, 4, 3, 5, 5, 5]),
      hook('The suspect said nothing. He was dead.', 'Droge humor, kort.', [4, 5, 4, 5, 5, 5, 4]),
      hook('This pope lost a trial after his own funeral.', 'Sterk contrast.', [5, 4, 4, 4, 5, 5, 5]),
      hook('Worst day in court ever? Ask this dead pope.', 'Speels, iets vager.', [4, 4, 3, 5, 5, 5, 4]),
      hook('They dug up a pope to ask him questions.', 'Vreemd en direct.', [5, 5, 4, 4, 5, 5, 5]),
      hook('One man screams. The other one is a body.', 'Beeldend, maar wat zwaarder.', [3, 4, 4, 3, 5, 5, 4]),
      hook('Can a dead man be guilty? Rome said yes.', 'Vraag en antwoord in één adem.', [5, 4, 3, 4, 5, 5, 5]),
      hook('Meet the quietest suspect in history.', 'Grappig als je het verhaal al kent.', [3, 4, 2, 4, 5, 5, 3]),
    ],
    openings: [
      look('SUSPECT: DEAD', 'A dead pope with crosses for eyes sits in front of the judge.', 'courtroom', 'zoom_in', 'sting', ['pope', 'dizzy', 'idle', 'center']),
      look('ANY QUESTIONS?', 'A judge points at a silent dead pope.', 'courtroom', 'shake', 'thud', ['judge', 'angry', 'point', 'left', 'scroll'], ['pope', 'dizzy', 'idle', 'right']),
      look('HE IS WHAT?!', 'A monk panics next to a throne.', 'throne_room', 'zoom_in', 'pop', ['monk', 'shocked', 'panic', 'left'], ['pope', 'dizzy', 'idle', 'right']),
    ],
    scenes: [
      scene('Rome, the year eight hundred ninety-seven. Pope Stephen is furious with an earlier pope.', 'ROME, 897', 'The pope is red with anger.', 'rome', 'pan_right', 'pop', ['pope', 'angry', 'panic', 'center', 'scroll']),
      scene('That earlier pope is called Formosus. So Stephen has him dug up.', 'DUG UP?!', 'A servant with a torch is terrified.', 'dungeon', 'shake', 'thud', ['peasant', 'shocked', 'panic', 'left', 'torch'], ['pope', 'smug', 'point', 'right']),
      scene('They dress the body in fancy clothes and put it on a throne.', 'LOOKING GOOD', 'The dead pope wobbles in front of the throne.', 'throne_room', 'zoom_in', 'boing', ['pope', 'dizzy', 'idle', 'center']),
      scene('Stephen shouts his questions. A scared helper has to answer for the dead man.', 'UM… NO COMMENT', 'The accuser points, the helper shakes.', 'courtroom', 'pan_left', 'drum', ['judge', 'angry', 'point', 'left'], ['monk', 'scared', 'talk', 'right']),
      scene('The result? Guilty, of course. His body ends up in the river.', 'GUILTY!', 'The judge jumps, something splashes.', 'sea', 'static', 'splash', ['judge', 'smug', 'jump', 'center', 'scroll']),
      scene('But the people of Rome think this goes too far. That same year, Stephen lands in prison himself.', 'KARMA', 'Stephen sits in a cell, a guard laughs.', 'dungeon', 'zoom_out', 'thud', ['pope', 'sad', 'idle', 'left'], ['soldier', 'happy', 'laugh', 'right']),
    ],
    endings: [
      scene('Later, the whole trial was cancelled. Better late than never, right?', 'OOPS, OUR BAD', 'A scholar shrugs.', 'church', 'static', 'bell', ['scholar', 'confused', 'wave', 'center', 'book']),
      scene('Later, the trial was cancelled. The dead man won! Fair or not?', 'HE WON?!', 'The dead pope wobbles, a jester dances.', 'church', 'zoom_out', 'pop', ['pope', 'dizzy', 'dance', 'left'], ['jester', 'happy', 'dance', 'right']),
    ],
    descriptions: [
      'In 897, Pope Formosus went on trial in Rome. He was already dead. This is the Cadaver Synod.',
      'A throne, an angry pope and a suspect who said nothing: the strangest trial of the Middle Ages.',
      'Can you be guilty after you die? In 897, Rome said yes.',
    ],
    hashtags: ['#history', '#medieval', '#shorts', '#rome', '#weirdhistory'],
    thumbnailTexts: ['GUILTY… BUT DEAD', 'DEAD MAN ON TRIAL', 'HE SAID NOTHING'],
    why: 'De hook draait om één onmogelijk detail. De titel belooft precies wat de video laat zien.',
    sources: [4, 5, 6],
    claims: [
      { text: 'In 897 stond het lichaam van paus Formosus terecht in Rome.', kind: 'fact', sources: [4, 5] },
      { text: 'Stefanus belandde hetzelfde jaar zelf in de gevangenis.', kind: 'fact', sources: [4] },
      { text: 'Het proces is later ongeldig verklaard.', kind: 'fact', sources: [4, 5] },
    ],
    summary: 'Voorbeeld: de hoofdlijn staat in alle drie de bronnen. De woorden in de rechtszaal zijn een grap van de maker.',
  },
  {
    titles: ['The Rooster Who Went on Trial', '1474: A Rooster in Court', 'This Rooster Laid an Egg and Paid for It', 'The Scariest Egg of the Middle Ages', 'Rooster. Egg. Court Case.'],
    hooks: [
      hook('A rooster lays an egg. The city calls a judge.', 'Twee korte zinnen, twee keer verbazing.', [5, 5, 4, 5, 5, 5, 5]),
      hook('This egg scared a whole city.', 'Klein ding, groot gevolg.', [5, 5, 4, 4, 5, 5, 5]),
      hook('Can a chicken break the law? In 1474, yes.', 'Leuke vraag, maar een haan is net iets anders.', [4, 4, 2, 5, 5, 5, 4]),
      hook('A rooster went to court because of an egg.', 'Heel duidelijk, iets minder spanning.', [5, 4, 3, 5, 5, 5, 5]),
      hook('Why was everybody afraid of this egg?', 'Vraag, maar zonder de rechtszaak.', [4, 5, 4, 3, 5, 5, 4]),
      hook('The most dangerous breakfast in history.', 'Grappig, nog vaag.', [3, 4, 3, 5, 5, 5, 3]),
      hook('Guilty of laying an egg. Really.', 'Kort en droog.', [4, 4, 3, 5, 5, 5, 5]),
      hook('This rooster needed a lawyer.', 'Sterk beeld, weinig context.', [4, 4, 3, 5, 5, 5, 4]),
      hook('One egg. One rooster. Total panic.', 'Ritme, maar weinig nieuws.', [4, 4, 4, 4, 5, 5, 4]),
      hook('Medieval people had a problem with this bird.', 'Te algemeen.', [3, 3, 2, 3, 4, 4, 4]),
    ],
    openings: [
      look('A ROOSTER. AN EGG.', 'A rooster looks at itself in shock.', 'village', 'zoom_in', 'pop', ['chicken', 'shocked', 'jump', 'center']),
      look('CALL THE JUDGE!', 'A peasant panics next to a rooster.', 'market', 'shake', 'bell', ['peasant', 'scared', 'panic', 'left'], ['chicken', 'confused', 'idle', 'right']),
      look('THE SUSPECT', 'A rooster stands in front of a strict judge.', 'courtroom', 'zoom_in', 'thud', ['judge', 'angry', 'point', 'left', 'scroll'], ['chicken', 'scared', 'idle', 'right']),
    ],
    scenes: [
      scene('Basel, fourteen seventy-four. For us a strange story. For them, a disaster.', 'BASEL, 1474', 'People run around in panic.', 'market', 'pan_right', 'bell', ['peasant', 'scared', 'panic', 'left'], ['merchant', 'shocked', 'run', 'right']),
      scene('People believed that a rooster egg could hatch a basilisk.', 'A BASILISK?!', 'A scholar reads aloud and shivers.', 'laboratory', 'zoom_in', 'sting', ['scholar', 'scared', 'point', 'center', 'book']),
      scene('That is a monster that can kill you with one look. Not a great pet.', "DON'T LOOK", 'A knight panics near a confused rooster.', 'dungeon', 'shake', 'drum', ['knight', 'scared', 'panic', 'left', 'sword'], ['chicken', 'confused', 'idle', 'right']),
      scene('So they hold a real trial. The suspect? One rooster.', 'THE SUSPECT', 'The rooster faces a strict judge.', 'courtroom', 'pan_left', 'thud', ['judge', 'angry', 'point', 'left', 'scroll'], ['chicken', 'scared', 'idle', 'right']),
      scene('The defence tries: he did not mean to! And nobody proved a deal with the devil.', 'NOT ON PURPOSE!', 'The lawyer waves his arms.', 'courtroom', 'static', 'boing', ['scholar', 'happy', 'talk', 'left', 'scroll'], ['judge', 'confused', 'think', 'right']),
      scene('It does not help. The rooster and the egg are both sentenced to the fire.', 'GUILTY', 'The judge stays strict, the crowd cheers.', 'market', 'zoom_out', 'drum', ['judge', 'smug', 'idle', 'left'], ['peasant', 'happy', 'jump', 'right', 'torch']),
    ],
    endings: [
      scene('It was probably just a hen that looked like a rooster. Wrong bird! Would you have been fair?', 'SORRY, HEN', 'A hen looks angrily into the camera.', 'village', 'zoom_in', 'pop', ['chicken', 'angry', 'idle', 'center']),
      scene('Today we just call it breakfast. Which animal should go to court next?', 'WHO IS NEXT?', 'A pig and a rooster look at each other.', 'street', 'zoom_out', 'boing', ['pig', 'scared', 'idle', 'left'], ['chicken', 'smug', 'laugh', 'right']),
    ],
    descriptions: [
      'In 1474, the city of Basel put a rooster on trial for laying an egg. The fear behind it: a basilisk.',
      'Animal trials really happened. This rooster got a judge, a defence and a verdict.',
      'One egg, one rooster and a whole city in panic. Medieval logic in under a minute.',
    ],
    hashtags: ['#history', '#medieval', '#shorts', '#animals', '#funnyhistory'],
    thumbnailTexts: ['GUILTY ROOSTER?', 'THIS EGG = PANIC', 'BIRD ON TRIAL'],
    why: 'De hook is in één tel te begrijpen, ook zonder geluid. De titel herhaalt het raadsel zonder de afloop te verklappen.',
    sources: [7, 8, 9],
    claims: [
      { text: 'In 1474 werd in Bazel een haan berecht om een ei.', kind: 'fact', sources: [7, 9] },
      { text: 'Uit een hanenei komt een basilisk.', kind: 'legend', sources: [8] },
      { text: 'Het was waarschijnlijk een hen die op een haan leek.', kind: 'disputed', sources: [7] },
    ],
    summary: 'Voorbeeld: het proces is beschreven; de basilisk is volksgeloof en zo staat het ook in het script.',
  },
  {
    titles: ['The Meeting That Fell Through the Floor', '1184: The Floor Could Not Hold', 'The Smelliest Disaster in History', 'A King Survived This Broken Floor', 'Why You Should Sit by the Window'],
    hooks: [
      hook('This meeting went so badly that the floor broke.', 'Iedereen kent slechte vergaderingen; dit is de overtreffende trap.', [5, 5, 4, 5, 5, 5, 5]),
      hook('A window seat saved this king.', 'Klein besluit, groot gevolg.', [5, 5, 4, 4, 5, 5, 4]),
      hook('You do not want to know what was below.', 'Spanning, maar iets te vaag.', [3, 5, 4, 4, 5, 5, 4]),
      hook('Everybody came to the meeting. Then came the crack.', 'Mooie opbouw.', [4, 5, 4, 4, 4, 5, 5]),
      hook('Worst meeting ever? It happened in 1184.', 'Herkenbaar en kort.', [4, 4, 3, 5, 5, 5, 5]),
      hook('This floor was hiding a very smelly secret.', 'Grappig vermoeden.', [4, 5, 3, 5, 5, 5, 5]),
      hook('A king, a full room and one weak floor.', 'Drie beelden, je voelt het aankomen.', [5, 4, 3, 4, 5, 5, 5]),
      hook('Do not stand in the middle of this room.', 'Waarschuwing, trekt aandacht.', [3, 5, 4, 3, 5, 5, 4]),
      hook('They wanted peace. They got a disaster.', 'Contrast, maar zonder detail.', [4, 4, 4, 2, 5, 5, 4]),
      hook('History can be a very dirty place.', 'Te algemeen.', [2, 3, 2, 3, 5, 5, 3]),
    ],
    openings: [
      look('CRACK…', 'Nobles feel the floor shake.', 'castle', 'shake', 'thud', ['king', 'shocked', 'fall', 'left'], ['queen', 'scared', 'panic', 'right']),
      look('WORST MEETING', 'A king talks while a knight falls.', 'throne_room', 'zoom_in', 'sting', ['king', 'angry', 'talk', 'left', 'scroll'], ['knight', 'shocked', 'fall', 'right']),
      look('UH OH', 'A peasant points at the ceiling.', 'dungeon', 'shake', 'drum', ['peasant', 'scared', 'point', 'center']),
    ],
    scenes: [
      scene('Erfurt, eleven eighty-four. King Henry wants to end a fight between two powerful men.', 'ERFURT, 1184', 'The king stands with an angry lord.', 'throne_room', 'pan_right', 'bell', ['king', 'smug', 'talk', 'left', 'scroll'], ['merchant', 'angry', 'fight', 'right']),
      scene('All the nobles come to watch, until the room is completely full.', 'FULL HOUSE', 'The room gets fuller and fuller.', 'throne_room', 'zoom_out', 'drum', ['knight', 'happy', 'walk', 'left'], ['queen', 'smug', 'wave', 'right']),
      scene('Then the wooden floor breaks. Almost everybody falls down.', 'THERE THEY GO', 'Nobles fall with waving arms.', 'dungeon', 'shake', 'whoosh', ['knight', 'shocked', 'fall', 'left'], ['merchant', 'scared', 'fall', 'right']),
      scene('And under the building? The toilet pit. Yes. That pit.', 'OH NO', 'A peasant holds his nose.', 'dungeon', 'zoom_in', 'splash', ['peasant', 'dizzy', 'point', 'center']),
      scene('Old records say that around sixty people died. So this was a real disaster.', 'A REAL DISASTER', 'A monk writes it down sadly.', 'church', 'static', 'bell', ['monk', 'sad', 'think', 'center', 'book']),
      scene('The king survived. He was sitting in a stone corner, by the window.', 'BEST SEAT', 'The king sits safely in his corner.', 'castle', 'zoom_in', 'pop', ['king', 'shocked', 'idle', 'center']),
    ],
    endings: [
      scene('So in your next meeting, take the window seat. Where would you sit?', 'WINDOW SEAT!', 'The king waves with relief.', 'street', 'zoom_out', 'boing', ['king', 'happy', 'wave', 'left'], ['jester', 'happy', 'laugh', 'right']),
      scene('And that is why this meeting should have been a letter. Agree?', 'SEND A LETTER', 'The king holds a scroll, a monk nods.', 'street', 'zoom_out', 'pop', ['king', 'smug', 'talk', 'left', 'scroll'], ['monk', 'happy', 'idle', 'right']),
    ],
    descriptions: [
      'In 1184, a floor in Erfurt broke during a royal meeting. Below it was the toilet pit.',
      'King Henry survived one of the smelliest disasters of the Middle Ages, thanks to his seat.',
      'A meeting, a full room and a wooden floor. What could go wrong?',
    ],
    hashtags: ['#history', '#medieval', '#shorts', '#king', '#weirdhistory'],
    thumbnailTexts: ['THE FLOOR BROKE', 'DO NOT LOOK DOWN', 'WORST MEETING'],
    why: 'De hook is herkenbaar voor iedereen met een baan. De titel is grappig, maar de video noemt de slachtoffers met respect.',
    sources: [10, 11, 12],
    claims: [
      { text: 'In 1184 brak in Erfurt de vloer tijdens een bijeenkomst van koning Hendrik.', kind: 'fact', sources: [10] },
      { text: 'Er vielen rond de zestig doden.', kind: 'disputed', sources: [10] },
      { text: 'De koning zat in een stenen nis en overleefde het.', kind: 'fact', sources: [10, 11] },
    ],
    summary: 'Voorbeeld: de ramp is goed beschreven; het aantal doden verschilt per bron, daarom zegt het script "around sixty".',
  },
];

/** Scores in the order of SF_CRITERIA; the last three are risks (1 = good). */
const idea = (title: string, angle: string, s: number[], sources: number[]): Omit<SfIdea, 'id' | 'total'> => ({
  title,
  angle,
  scores: Object.fromEntries(SF_CRITERIA.map((c, i) => [c, s[i]])) as SfIdea['scores'],
  sources,
});

/** The first four match DEMO_SHORTS by position. */
export const DEMO_IDEAS: Omit<SfIdea, 'id' | 'total'>[] = [
  idea('The War of the Bucket', 'A trophy that became more famous than the war', [5, 5, 5, 4, 5, 5, 4, 4, 5, 5, 5, 5, 4, 5, 3, 1, 1], [1, 2, 3]),
  idea('The dead pope in court', 'A trial where the suspect says nothing', [5, 5, 5, 5, 5, 5, 4, 4, 5, 5, 5, 5, 4, 5, 4, 1, 2], [4, 5, 6]),
  idea('The rooster and the egg', 'A city in panic over breakfast', [5, 5, 5, 4, 5, 5, 4, 4, 5, 5, 5, 5, 5, 5, 3, 1, 1], [7, 8, 9]),
  idea('The floor of Erfurt', 'The worst meeting ever', [5, 5, 4, 4, 4, 5, 4, 4, 5, 5, 4, 5, 3, 5, 4, 1, 2], [10, 11, 12]),
  idea('Animals with a lawyer', 'How an animal trial worked, step by step', [4, 4, 4, 3, 4, 4, 3, 4, 3, 3, 4, 3, 5, 5, 2, 1, 1], [7, 8, 9]),
  idea('The small army that won', 'How the outnumbered side beat Bologna', [3, 4, 3, 3, 4, 3, 2, 4, 4, 3, 3, 3, 3, 4, 3, 1, 2], [1, 2, 3]),
  idea('Who was Formosus?', 'The life of the pope before the trial', [3, 3, 2, 3, 3, 3, 2, 4, 3, 2, 2, 2, 2, 4, 2, 1, 1], [4, 5, 6]),
  idea('What is a basilisk?', 'The monster from a rooster egg', [4, 4, 4, 4, 5, 5, 4, 3, 4, 4, 4, 4, 5, 5, 4, 2, 1], [7, 8, 9]),
  idea('Why toilets were under great halls', 'Medieval building with a smell', [4, 4, 4, 2, 3, 4, 3, 3, 4, 3, 3, 4, 4, 5, 2, 1, 1], [10]),
  idea('The helper who spoke for a body', 'The worst job of the year 897', [4, 4, 5, 4, 4, 4, 2, 3, 4, 4, 4, 4, 4, 5, 2, 1, 1], [4, 5, 6]),
];
