// The words of The Hush at Wellpoint: the opening, a line for each beat and
// decision, and the three endings. Beat and decision lines are clauses starting
// in lower case with no full stop; ending sentences are whole. Beats 2, 4 and 6
// can come anywhere in town, so their lines say where to go rather than "here".

import type { EndingPart, StoryText } from '../../types.ts'

/** What beat 4 and beat 5 did, told differently by each ending. */
function aftermath(council: string, brethren: string, neither: string, hers: string, yours: string, unmet: string): EndingPart[] {
  return [
    { cases: [{ flag: 'side:council', text: council }, { flag: 'side:brethren', text: brethren }], otherwise: neither },
    { cases: [{ flag: 'slip:hers', text: hers }, { flag: 'slip:yours', text: yours }], otherwise: unmet },
  ]
}

export const story: StoryText = {
  words: {
    tagline: 'A fishing town makes you welcome, and at low water its wells whisper your name.',
    clock: 'Hush',
    clockLost: 'you lose {turns} of hush',
    clockWon: 'you win back {turns} of hush',
    outOfClock: 'out of hush',
    pulledBack: 'the townsfolk carry you back to {place}',
    home: 'the town',
    background: 'whispering wells, gulls, swinging lamps',
  },
  locks: {
    ironGrate: {
      name: 'the Shore Drain',
      knownWhen: 'closed:shoreDrain',
      cases: [],
      otherwise: 'the tide has filled it to the roof, so your way now is up into the town',
    },
    ironRungs: {
      name: 'the way down Greypool Well',
      knownWhen: 'share:owed',
      cases: [],
      otherwise: 'chained until you carry the Council’s basket from the Brine Cellar, past the Cliff Road',
    },
    pumpShaft: {
      name: 'the pump-house way',
      knownWhen: 'sides:open',
      cases: [{ flag: 'side:brethren', text: 'your word is with the Brethren, so go down by the crypt under the chapel' }],
      otherwise: 'Obed Crole holds the key and wants your word at the Post Office first',
    },
    cryptStair: {
      name: 'the crypt way',
      knownWhen: 'sides:open',
      cases: [{ flag: 'side:council', text: 'your word is with the Council, so go down by the pump house in Well Square' }],
      otherwise: 'Amery Stott holds the key and wants your word at the chapel first',
    },
    thirdStep: {
      name: 'the stair under the sea',
      knownWhen: 'nan:found',
      cases: [],
      otherwise: 'first settle the matter of your slip with Nan Ockley in the Tally Room',
    },
  },
  opening:
    'Wellpoint is a grey-stone fishing town wedged between the cliff and the sea. ' +
    'You came on the late boat with a sealed letter of introduction that promises you a clerk’s place at the Post Office, and the boat did not linger. ' +
    'A lamp swings on its hook at the Old Jetty. The tide is two steps under the third step. ' +
    'A small boy with sea-grey eyes watches you without blinking and says, very softly, “They’ve been waiting.” ' +
    'Then he walks into the Shore Drain, looking back to see that you follow.',
  beats: {
    theName: 'under the town, in the Black Cistern, the water whispers your own name, which you have told to nobody here',
    theWelcome: 'the town counts you one of its own now, and every house owes the wells a share: yours is to carry the Council’s basket up from the Brine Cellar of the Salting House, at the far end of the Cliff Road',
    theSlips: 'the wells are fed on names written on slips, and the newest is yours, in the same hand as your letter; in Well Square they will want to know what you saw',
    theSides: 'Obed Crole wants the names to keep going down, Amery Stott wants them stopped, and each asks for your word, Crole at the Post Office and Stott at the chapel',
    theHand: 'the hand on your slip is Nan Ockley’s, who wrote the letter that brought you, so that your name could go down in place of the boy’s',
    theEar: 'what listens under the sea has turned its ear to you; the way to it goes down by the Third Step below the Old Jetty, and what it hears is yours to settle',
  },
  decisions: {
    'basket:carried': 'you shoulder the Council’s basket, and the chain comes off Greypool Well',
    'side:council': 'you have given your word to Obed Crole',
    'side:brethren': 'you have given your word to Amery Stott',
    'slip:hers': 'you lay a slip with Nan Ockley’s own name where yours was, and she watches you do it',
    'slip:yours': 'you leave your name where it lies, and the boy’s stays off the pile',
  },
  endings: {
    mute: {
      opening: 'You shut your mouth and give it nothing until the water draws back. It loses you, and for the first time in your life nothing at all is waiting to hear your name.',
      parts: aftermath(
        'Obed Crole writes down that nothing was given, and begins to count the doors.',
        'Amery Stott unties the chapel bell and rings it until the whole town comes out.',
        'In the morning the wells taste faintly of salt.',
        'Nan Ockley’s slip is still down there, and at night she sits up listening for it.',
        'Nan Ockley does not thank you, but every week a loaf is left at your door.',
        'You never learn who it was that sent for you.',
      ),
    },
    kept: {
      opening: 'You climb back up with it still listening. Wellpoint has a place laid for you, and you take it, and in time you learn to smile without saying which.',
      parts: aftermath(
        'Obed Crole shakes your hand and gives you the key to the pump house.',
        'Amery Stott sees your face at the Council’s table and crosses the street.',
        'By spring the wells are as sweet as ever.',
        'Nan Ockley is never asked after, and Wim comes to you for his supper.',
        'Nan Ockley sorts the post beside you and helps you write the next letter.',
        'The next letter of introduction is already in the post.',
      ),
    },
    told: {
      opening: 'You say every name in the tally at once, the elders’ and the children’s and your own, until it cannot hold another. The wells stop whispering, and Wellpoint has no more secrets from itself.',
      parts: aftermath(
        'Obed Crole hears his own name go down and does not speak again.',
        'Amery Stott rings the chapel bell and reads the struck names aloud, one by one.',
        'In the morning the wells are salt, and nobody can draw from them.',
        'Nan Ockley takes Wim’s hand and walks him to the cliff to see the road dug clear.',
        'Nan Ockley burns every copy of the letter she wrote, and Wim sleeps the night through.',
        'Somewhere, someone stops waiting for the next boat.',
      ),
    },
  },
}
