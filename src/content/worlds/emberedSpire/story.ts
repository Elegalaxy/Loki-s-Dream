// The words of The Embered Spire: the opening, a line for each beat and decision,
// and the three endings. Beat and decision lines are clauses starting in lower
// case with no full stop; ending sentences are whole.

import type { EndingPart, StoryText } from '../../types.ts'

/** What beat 4 and beat 5 did, told differently by each ending. */
function aftermath(council: string, climb: string, neither: string, down: string, climbing: string, unmet: string): EndingPart[] {
  return [
    { cases: [{ flag: 'side:council', text: council }, { flag: 'side:climb', text: climb }], otherwise: neither },
    { cases: [{ flag: 'ilven:down', text: down }, { flag: 'ilven:climbing', text: climbing }], otherwise: unmet },
  ]
}

export const story: StoryText = {
  words: {
    tagline: 'Climb a city built on a sleeping god, and find your brother.',
    clock: 'Breath',
    clockLost: 'the bad air costs you {turns} of breath',
    clockWon: 'you win back {turns} of breath',
    outOfClock: 'out of breath',
    pulledBack: 'your mark drags you back to {place}',
    home: 'the Spire',
    background: 'passers-by',
  },
  locks: {
    shaftLip: {
      name: 'the Cracked Shaft',
      knownWhen: 'closed:crackedShaft',
      cases: [],
      otherwise: 'closed since the Council claimed you',
    },
    hangingCathedral: { name: 'the way up', knownWhen: 'mark:claimed', cases: [], otherwise: 'the Dead Furnace must burn first' },
    councilSteps: {
      name: 'the Council’s way up',
      knownWhen: 'trial:open',
      cases: [{ flag: 'side:climb', text: 'your word is with the Long Climb' }],
      otherwise: 'the Council wants your word first',
    },
    smugglersChimney: {
      name: 'the Long Climb’s way up',
      knownWhen: 'trial:open',
      cases: [{ flag: 'side:council', text: 'your word is with the Council' }],
      otherwise: 'the Long Climb wants your word first',
    },
    rimGate: { name: 'the way to the summit', knownWhen: 'ilven:found', cases: [], otherwise: 'first decide what to do about Ilven' },
  },
  opening:
    'The Embered Spire climbs the flank of Mount Vyrr in eight tiers, and the mountain under it is asleep. ' +
    'You were born with an ember mark, and what the mountain marks it does not let die. ' +
    'Your brother Ilven went up to rig the lifts and stopped sending word. ' +
    'You are in the Lift Alcove on the third tier, with his hook in your belt. ' +
    'The only way he could have gone is the Cracked Shaft.',
  beats: {
    theFall: 'the lift is down behind you, and its cable was cut',
    theClaim: 'the Council claims every marked climber, and the Dead Furnace must burn before the way up opens to you',
    theHands: 'you now know the fissures are being cut by hand',
    theTrial: 'the Council and the Long Climb both want your word, now that you know what is being done to the mountain',
    theBrother: 'Ilven is alive, and it is he who is waking the mountain',
    theSleeper: 'the god lies dreaming, and whether it goes on sleeping is yours to settle',
  },
  decisions: {
    'pass:earned': 'the furnace burns again, and the Cinder Guild lets you up to the Hanging Cathedral',
    'side:council': 'you have given your word to Orsa Kell',
    'side:climb': 'you have given your word to the Long Climb',
    'ilven:down': 'you bring Ilven down off his ropes',
    'ilven:climbing': 'you leave Ilven to his climb',
  },
  endings: {
    asleep: {
      opening: 'You sing until the glow under the mountain dims, and the city stays safe while the marked go on paying for it.',
      parts: aftermath(
        'Orsa Kell writes your name at the head of the Council’s count and asks you, gently, not to leave the Spire.',
        'Fennick Moll brings no word from the Long Climb, which has nothing left to say to you.',
        'The Council goes on counting the marked, and nobody asks you to explain what you did.',
        'Ilven sits beside you at the Ember Shrine and will not meet your eye, but he stays.',
        'Somewhere up the stair Ilven goes on with his ropes, and you know what he means to do with them.',
        'You never learn whether your brother thinks you chose well.',
      ),
    },
    awake: {
      opening: 'You turn your back on the eye. The mountain rises, the tiers empty, and the marked stop paying.',
      parts: aftermath(
        'Orsa Kell stays in the Hanging Cathedral and goes on singing to a god that is done with sleep.',
        'Fennick Moll leads the last carts of the Long Climb down the slope and saves you a place.',
        'The lifts run all night, carrying down people who have nowhere else to live.',
        'Ilven walks down with you through the falling ash, worn out but alive.',
        'Ilven watches the peak open from his ropes, and you do not see him come down.',
        'Among all the faces on the road down, you keep looking for one.',
      ),
    },
    dreamer: {
      opening: 'You take hold of the dream, and from now on the city is as kind as you are.',
      parts: aftermath(
        'Orsa Kell kneels to you, and you have to decide whether to let her.',
        'Fennick Moll asks what you mean to do about the lifts, and waits for your answer.',
        'The tiers wake to warmer floors and nobody knows whom to thank.',
        'Ilven keeps watch over your sleeping body and talks to you as if you could answer.',
        'In the dream you feel Ilven tying off his lines one by one, and you let him climb on.',
        'You search the whole dream for your brother and are never quite sure you have him.',
      ),
    },
  },
}
