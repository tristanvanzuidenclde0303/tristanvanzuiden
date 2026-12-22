/** Big, famous history with a detail few people know. Looked up on 22 December 2026; every order still does its own research and fact check. */
export interface SfTopic {
  id: string;
  /** Shown to you, in Dutch. */
  label: string;
  teaser: string;
  order: string;
}

const order = (about: string, story: string[], hook: string, joke: string, extra = '') => `Create 1 funny animated history Short about ${about}.

THE STORY, for someone who knows nothing about history:
${story.map((s) => `- ${s}`).join('\n')}

HOOK idea: ${hook} Do not hint at the surprise earlier, also not in the title.
RUNNING JOKE: ${joke}

Name the famous part in the first two sentences, so everybody knows where we are. Explain every why in plain words. Full sentences that flow, like telling a friend. The viewer has to think: I never knew that. 38 to 45 seconds. End with a short question.

RULES: follow the sources if I am wrong. No invented quotes, only thoughts that are clearly jokes.${extra ? ` ${extra}` : ''}`;

const WAR = 'It is war: laugh about the plan, the bosses and the absurd situation, never about victims. No flags or symbols of the Nazis.';

export const SF_TOPICS: readonly SfTopic[] = [
  {
    id: 'caesar-pirates',
    label: 'Rome: Caesar en de piraten',
    teaser: 'Piraten ontvoerden Julius Caesar. Hij vond het losgeld te laag.',
    order: order('the day pirates kidnapped the young Julius Caesar', [
      'Julius Caesar will be the most famous Roman ever. But now he is only a young man on a ship, and pirates grab him.',
      'WHY: rich Romans are worth money. The pirates want twenty talents of silver, a fortune.',
      'Caesar laughs at them. He is offended. He is worth at least fifty!',
      'His men leave to find the money. He is alone with killers for weeks.',
      'But he acts as if they work for him. They must be quiet when he sleeps. He reads them his poems and calls them barbarians if they do not clap.',
      'He says with a smile: when I am free, I will come back and punish you all. They laugh. What a funny guy!',
      'The money comes. He is free.',
      'SURPRISE: he was not joking. He gets ships, sails back and catches them.',
    ], 'this prisoner was angry that his ransom was too low.', 'step by step the pirates become the staff of their own prisoner.', 'Source: Plutarch. Do not show the punishment.'),
  },
  {
    id: 'ghost-army',
    label: 'Tweede Wereldoorlog: het leger van lucht',
    teaser: 'Twee Fransen zagen vier soldaten een tank optillen.',
    order: order('the Ghost Army, the American soldiers with inflatable tanks in World War Two', [
      'France, 1944, World War Two. Hero: Arthur Shilstone, a real American soldier and artist.',
      'His job: guard a camp full of tanks. Nobody may come close.',
      'WHY: the tanks are balloons. About 1,100 men, many of them artists, play a huge army, so the Germans look at the wrong place.',
      'Trucks with giant speakers play army sounds.',
      'If anybody finds out, the trick is dead.',
      'Then two Frenchmen on bicycles get past the guards. They see four soldiers pick up a tank of forty tons and turn it around.',
      'They stare at Arthur. He has to say something. Now!',
      'SURPRISE: he only says: "The Americans are very strong."',
      'It all stayed secret for about fifty years.',
    ], 'two men on bicycles saw four soldiers lift a tank.', 'Arthur guards balloons with a very serious face.', `Arthur told that quote himself, so it may stay. Laugh about the situation, never about victims. No Nazi symbols.`),
  },
  {
    id: 'vikings-paris',
    label: 'Vikingen: Parijs betaalt',
    teaser: 'Parijs betaalde de Vikingen om weg te gaan. Slecht idee.',
    order: order('the Vikings who came to Paris in the year 845', [
      'The Vikings, the most feared warriors of Europe, sail up the river with about 120 ships. Straight to Paris.',
      'King Charles the Bald has to stop them. He splits his army over the two sides of the river, so the Vikings simply attack the smaller half first.',
      'Paris is taken and robbed. The king has no good plan left.',
      'So he does something new: he pays them to go away. About 7,000 pounds of silver and gold.',
      'WHY that sounds smart: they leave at once. Problem solved.',
      'SURPRISE at the end: now every Viking knows that Paris pays. It was the first of about thirteen payments to Vikings by the kings of the Franks.',
    ], 'this king found the worst way ever to get rid of Vikings.', 'the Vikings behave like very satisfied customers.', 'No jokes about the people who died.'),
  },
  {
    id: 'nero-olympics',
    label: 'Griekenland: Nero wint de Olympische Spelen',
    teaser: 'Keizer Nero viel uit zijn wagen en werd toch kampioen.',
    order: order('the Roman emperor Nero at the Olympic Games in ancient Greece', [
      'The Olympic Games of ancient Greece are the biggest sports event in the world. And now the emperor of Rome wants to win.',
      'WHY that is a problem: he rules the world and is not used to losing. The Games are even moved to another year for him.',
      'The chariot race. Everybody comes with four horses. Nero comes with ten.',
      'Ten horses are too many. He falls out of his chariot. They put him back, and he still cannot finish.',
      'The judges now have to tell the most powerful man on earth that he lost.',
      'They do not. He is the winner, because he would have won if he had finished.',
      'SURPRISE at the end: after his death the Greeks said those Games had never counted.',
    ], 'he fell off, did not finish, and won the Olympics.', 'the judges get more and more creative with the rules.', 'The story comes from Suetonius and Cassius Dio.'),
  },
  {
    id: 'spartans-late',
    label: 'Griekenland: de Spartanen komen te laat',
    teaser: 'De beste soldaten ter wereld misten de belangrijkste slag.',
    order: order('the Spartans, who came too late for the Battle of Marathon', [
      'The Spartans are the toughest soldiers of ancient Greece. In 490 BC they are needed more than ever.',
      'WHY: the huge Persian empire lands near Athens. Athens is much smaller and sends its fastest runner to Sparta for help.',
      'He runs about 240 kilometres in two days.',
      'Sparta says: of course we help. But first we have to wait for the full moon. Their religion forbids them to march before it.',
      'So Athens has to fight almost alone at Marathon. This looks impossible.',
      'Then the Spartans come after all, marching at top speed.',
      'SURPRISE at the end: the battle is already over and Athens has won. The Spartans look around the battlefield, say well done, and walk home.',
    ], 'the best soldiers in the world missed the battle.', 'Sparta treats the end of the world as an appointment in a busy calendar.', 'The story comes from Herodotus. No jokes about the dead.'),
  },
  {
    id: 'christmas-truce',
    label: 'Eerste Wereldoorlog: kerst in de loopgraven',
    teaser: 'Vijanden stopten zelf met vechten en ruilden knopen.',
    order: order('the Christmas Truce of 1914 in World War One', [
      'World War One, Christmas Eve 1914. British and German soldiers lie in cold, wet trenches, very close to each other.',
      'WHY everybody is surprised: the war should have been over by Christmas.',
      'Then the Germans start to sing. The British think it is a trick. Then they sing back.',
      'One man climbs out without a weapon. This can go very wrong.',
      'Nobody shoots. In many places they shake hands and swap buttons, cigarettes and food. Here and there somebody brings a ball.',
      'It happened without permission, and many of the bosses were furious.',
      'SURPRISE at the end: about 100,000 men took part, and it never became this big again.',
    ], 'the enemy climbed out of his trench, with a present.', 'a very serious officer who cannot find the rule against swapping buttons.', `End warm, not silly. ${WAR}`),
  },
];
