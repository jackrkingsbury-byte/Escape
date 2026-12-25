/* Four Tuesdays, ready to run. Every fact carries the page it was checked against, so a host can settle an argument.
   In a fib question, `fib` is the made-up one (0, 1 or 2) and `truth` is what really happened. */
(function (root) {
  'use strict';
  const wiki = (page) => ['Wikipedia', `https://en.wikipedia.org/wiki/${page}`];
  const sums = ['Worked out by hand', null];

  const same = (...prompts) => ({ kind: 'same', questions: prompts.map((ask) => ({ ask })) });
  const list = (...prompts) => ({ kind: 'list', questions: prompts.map(([ask, note]) => ({ ask, note })) });
  const dare = (...prompts) => ({ kind: 'dare', questions: prompts.map(([ask, note, seconds]) => ({ ask, note, seconds })) });
  const fib = (...sets) => ({ kind: 'fib', questions: sets });
  const close = (...qs) => ({ kind: 'close', questions: qs });

  const NIGHTS = [
    {
      id: 'plane', name: 'The Paper Plane One', color: 'cobalt', pitch: 'Quick questions, one good fib and a paper plane final.',
      rounds: [
        same('Something in every kitchen drawer', 'A good excuse to leave a party early', 'The best thing on a breakfast plate', 'Something everyone pretends to understand', 'A word that rhymes with “blue”', 'An animal that would be rude if it could talk'),
        fib(
          { options: ['An octopus has three hearts.', 'Wombats do cube-shaped poo.', 'Flamingos hatch bright pink.'], fib: 2, truth: 'They hatch with grey down. The pink comes later.',
            sources: [wiki('Octopus'), wiki('Wombat'), ['San Diego Zoo', 'https://animals.sandiegozoo.org/animals/flamingo']] },
          { options: ['Play-Doh began as a wallpaper cleaner.', 'The first computer mouse was made of glass.', 'Bubble wrap started out as wallpaper.'], fib: 1, truth: 'It was wood.',
            sources: [wiki('Play-Doh'), ['Computer History Museum', 'https://www.computerhistory.org/revolution/input-output/14/350'], wiki('Bubble_wrap')] },
          { options: ['The Eiffel Tower was pink when it opened.', 'The first barcode scanned at a supermarket till was on chewing gum.', 'Some of the ashes of the man who designed the Pringles can are buried in one.'], fib: 0, truth: 'It was reddish brown.',
            sources: [wiki('Eiffel_Tower'), ['Smithsonian', 'https://www.smithsonianmag.com/innovation/history-bar-code-180956704/'], ['NPR', 'https://www.npr.org/2008/06/03/91098067/inventors-ashes-buried-in-his-creation-pringles-can']] },
        ),
        list(['Things that are yellow', 'It has to be yellow most of the time.'], ['Words with a double O in them', 'Like “spoon”. No names.']),
        close(
          { ask: 'How many seconds did the Wright brothers’ first powered flight last?', answer: '12', unit: 'seconds', source: ['Smithsonian Air and Space Museum', 'https://airandspace.si.edu/collection-objects/1903-wright-flyer/nasm_A19610048000'] },
          { ask: 'How many minutes are there in a week?', answer: '10,080', unit: 'minutes', source: sums },
          { ask: 'How many tiles are in an English Scrabble set, blanks included?', answer: '100', unit: 'tiles', source: wiki('Scrabble_letter_distributions') },
        ),
        dare(
          ['Horse in the dark', 'One person shuts their eyes and draws a horse. The rest may only say up, down, left, right and stop. Then the room votes, and not for its own.', 90],
          ['Paper plane final', 'One sheet, one plane, one throw each table. Furthest wins. Throw where nobody is sitting and nothing is hot.', 120],
        ),
      ],
      tie: { ask: 'How many hours are there in a year that isn’t a leap year?', answer: '8,760', unit: 'hours', source: sums },
    },
    {
      id: 'tower', name: 'The Tall Tower One', color: 'coral', pitch: 'Quick questions, strange true facts and a tower made of whatever is on the table.',
      rounds: [
        same('Something you only clean when guests are coming', 'A sandwich filling', 'Something that is always late', 'A smell that means holidays', 'Something you lose every single week', 'The worst day for a birthday'),
        fib(
          { options: ['In Switzerland, the rules say you can’t keep one guinea pig on its own.', 'Australia is narrower than the Moon.', 'Scotland’s national animal is the unicorn.'], fib: 1, truth: 'It’s wider: almost 4,000 km against about 3,480 km.',
            sources: [['Swiss Federal Food Safety and Veterinary Office', 'https://www.blv.admin.ch/dam/fr/sd-web/0YIle51oPtuK/merkblatt-meerschweinchen-recht-fr.pdf'], ['Geoscience Australia', 'https://www.ga.gov.au/scientific-topics/national-location-information/dimensions/continental-extremities'], wiki('National_symbols_of_Scotland')] },
          { options: ['A day on Venus is longer than a year on Venus.', 'The twelve people who have walked on the Moon were all American.', 'Saturn is the only planet with rings.'], fib: 2, truth: 'Jupiter, Uranus and Neptune have them too.',
            sources: [['NASA', 'https://science.nasa.gov/venus/venus-facts/'], wiki('List_of_people_who_have_walked_on_the_Moon'), ['NASA', 'https://science.nasa.gov/uranus/facts/']] },
          { options: ['The first ketchup was made from tomatoes.', 'People used bread to rub out pencil before they used rubber.', 'A banana is a berry.'], fib: 0, truth: 'The name comes from a sauce made of fermented fish.',
            sources: [['National Geographic', 'https://www.nationalgeographic.com/culture/article/how-was-ketchup-invented'], ['Snopes', 'https://www.snopes.com/fact-check/bread-erase-pencil-marks/'], wiki('Banana')] },
        ),
        list(['Things with wheels', 'Toys count. So do suitcases.'], ['Countries with exactly five letters', 'Like Italy. If the room can’t agree, it doesn’t count.']),
        close(
          { ask: 'How many islands does Sweden have?', answer: '267,570', unit: 'islands', source: wiki('List_of_islands_of_Sweden') },
          { ask: 'How many squares are on a chessboard if you count every size of square?', answer: '204', unit: 'squares', source: sums },
          { ask: 'How many metres tall is Mount Everest?', answer: '8,849', unit: 'metres', source: wiki('Mount_Everest') },
        ),
        dare(
          ['Hum it', 'One person hums songs. The rest of the table names them. Count how many you get. Most wins.', 60],
          ['Tallest tower', 'Build it from what’s on your table. No glass, nothing hot, nothing sharp. It has to stand for five seconds.', 120],
        ),
      ],
      tie: { ask: 'How many days are there in four years, with one leap day?', answer: '1,461', unit: 'days', source: sums },
    },
    {
      id: 'strip', name: 'The Long Strip One', color: 'mint', pitch: 'Quick questions, old stories and one sheet of paper torn very, very carefully.',
      rounds: [
        same('What you say when you’re “on your way” but haven’t left', 'A song everyone knows the words to', 'A job you’d be terrible at', 'The best flavour of crisps', 'An instrument nobody should practise next door', 'Something people always borrow and never give back'),
        fib(
          { options: ['The first video on YouTube was about a cat.', 'The name Lego comes from the Danish for “play well”.', 'Nintendo began in 1889, making playing cards.'], fib: 0, truth: 'It was filmed in front of the elephants at a zoo.',
            sources: [wiki('Me_at_the_zoo'), ['The LEGO Group', 'https://www.lego.com/en-us/aboutus/lego-group/the-lego-group-history'], wiki('Nintendo')] },
          { options: ['There was teaching at Oxford before the Aztecs built their capital.', 'Cleopatra lived closer to the Moon landings than to the building of the Great Pyramid.', 'There were trees on Earth before there were sharks.'], fib: 2, truth: 'Sharks were here first.',
            sources: [wiki('University_of_Oxford'), wiki('Great_Pyramid_of_Giza'), ['Natural History Museum', 'https://www.nhm.ac.uk/discover/shark-evolution-a-450-million-year-timeline.html']] },
          { options: ['A group of flamingos is called a flamboyance.', 'Penguins have no knees.', 'Reindeer eyes turn from gold in summer to blue in winter.'], fib: 1, truth: 'They do. They’re hidden under the feathers.',
            sources: [wiki('Flamingo'), ['Penguins International', 'https://www.penguinsinternational.org/do-penguins-have-knees/'], wiki('Reindeer')] },
        ),
        list(['Things you’d see at a wedding', 'People count, but only once.'], ['Animals with three-letter names', 'Like “cat”. That one’s gone now.']),
        close(
          { ask: 'How many seconds long is the first video ever put on YouTube?', answer: '19', unit: 'seconds', source: wiki('Me_at_the_zoo') },
          { ask: 'How many time zones does France use, counting its territories overseas?', answer: '12', unit: 'time zones', source: wiki('Time_in_France') },
          { ask: 'How many spots are there on two ordinary dice?', answer: '42', unit: 'spots', source: sums },
        ),
        dare(
          ['Don’t look down', 'Draw the person opposite without looking at the paper or lifting the pen. One drawing a table goes to the room vote, if the person in it is happy with that.', 60],
          ['Longest strip', 'One sheet of paper. Tear it into the longest strip you can, all in one piece. If it snaps, measure the longest bit.', 120],
        ),
      ],
      tie: { ask: 'How many minutes are there in a 28-day February?', answer: '40,320', unit: 'minutes', source: sums },
    },
    {
      id: 'queue', name: 'The Silent Queue One', color: 'sunflower', pitch: 'Quick questions, a big fib about Tuesday and a queue where nobody can talk.',
      rounds: [
        same('Something in your bag you never use', 'What you’d buy first with a surprise $1,000', 'A famous person everybody likes', 'A board game that starts arguments', 'What you check you’ve got before you leave the house', 'The most annoying noise at breakfast'),
        fib(
          { options: ['The dot on an “i” is called a tittle.', '“Tuesday” comes from the word “two”.', '“Robot” first turned up in a Czech play.'], fib: 1, truth: 'It’s named after a god called Tiw.',
            sources: [['Merriam-Webster', 'https://www.merriam-webster.com/dictionary/tittle'], ['Merriam-Webster', 'https://www.merriam-webster.com/dictionary/Tuesday'], ['Merriam-Webster', 'https://www.merriam-webster.com/dictionary/robot']] },
          { options: ['The first text message said “Merry Christmas”.', 'A slot machine for holy water was described about 2,000 years ago.', 'The first email was sent by the Queen.'], fib: 2, truth: 'It was Ray Tomlinson, an American programmer, in 1971.',
            sources: [wiki('SMS'), wiki('Vending_machine'), wiki('Ray_Tomlinson')] },
          { options: ['You can easily see the Great Wall of China from the Moon.', 'Lightning can heat the air to five times hotter than the surface of the Sun.', 'Honeybees dance to tell each other where the flowers are.'], fib: 0, truth: 'You can’t see it from there at all.',
            sources: [wiki('Great_Wall_of_China'), ['US National Weather Service', 'https://www.weather.gov/safety/lightning-temperature'], ['Arizona State University', 'https://askabiologist.asu.edu/bee-dance-game/introduction.html']] },
        ),
        list(['Things that make a noise in a kitchen', 'You may not test them.'], ['Foods that start with P', 'Brand names don’t count.']),
        close(
          { ask: 'How many dollars did the cheapest first iPhone cost?', answer: '499', unit: 'dollars', source: ['Apple, January 2007', 'https://www.apple.com/newsroom/2007/01/09Apple-Reinvents-the-Phone-with-iPhone/'] },
          { ask: 'How many seconds does sunlight take to reach us?', answer: '500', unit: 'seconds, or 8 minutes 20', source: wiki('Sun') },
          { ask: 'How many countries are members of the United Nations?', answer: '193', unit: 'countries', source: ['United Nations', 'https://www.un.org/en/about-us'] },
        ),
        dare(
          ['Sell me this', 'Pick one thing on your table and give it a new name and a new use. Twenty seconds to pitch it. Then the room votes, and not for its own.', 90],
          ['Silent queue', 'No talking. Line up by how early you got up today, earliest first. Fastest table that gets it right wins.', 60],
        ),
      ],
      tie: { ask: 'How many seconds are there in a day?', answer: '86,400', unit: 'seconds', source: sums },
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = NIGHTS; else root.OrbitNights = NIGHTS;
})(globalThis);
