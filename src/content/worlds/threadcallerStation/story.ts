// The words of Threadcaller Station: the opening, a line for each beat and
// decision, and the three endings. Beat and decision lines are clauses starting
// in lower case with no full stop; ending sentences are whole. Every beat waits,
// so beat lines and shut-way reasons say where to go.

import type { EndingPart, StoryText } from '../../types.ts'

/** What beat 4 and beat 5 did, told differently by each ending. */
function aftermath(office: string, habitats: string, neither: string, relieved: string, answering: string, unmet: string): EndingPart[] {
  return [
    { cases: [{ flag: 'side:office', text: office }, { flag: 'side:habitats', text: habitats }], otherwise: neither },
    { cases: [{ flag: 'ansel:relieved', text: relieved }, { flag: 'ansel:answering', text: answering }], otherwise: unmet },
  ]
}

export const story: StoryText = {
  words: {
    tagline: 'Find out who still answers the calls on a station shut for forty years.',
    clock: 'Charge',
    clockLost: 'the cold draws {turns} of charge from your suit',
    clockWon: 'you win back {turns} of charge',
    outOfClock: 'out of charge',
    pulledBack: 'your thread draws you back to {place}',
    home: 'the Ring',
    background: 'recorded voices, station noises',
  },
  locks: {
    armLock: { name: 'the Supply Arm', knownWhen: 'closed:supplyArm', cases: [], otherwise: 'shut off to save heat for the Ring' },
    listeningPost: { name: 'the inner doors', knownWhen: 'roll:doubled', cases: [], otherwise: 'strike your old name off the Muster Board first' },
    officeStair: {
      name: 'the Office’s way up',
      knownWhen: 'sides:open',
      cases: [{ flag: 'side:habitats', text: 'your word is with the Free Habitats, so go over the hull from the Salvage Camp' }],
      otherwise: 'the Office wants your word first, given to Sabel Quist at the Listening Post',
    },
    outerHull: {
      name: 'the way over the hull',
      knownWhen: 'sides:open',
      cases: [{ flag: 'side:office', text: 'your word is with the Office, so take the Office’s way up from the Listening Post' }],
      otherwise: 'the Free Habitats want your word first, given to Kit Osei at the Salvage Camp',
    },
    turningGate: { name: 'the way to the line', knownWhen: 'ansel:found', cases: [], otherwise: 'first decide what to do about Ansel, up in the Answering Room' },
  },
  opening:
    'Threadcaller Station hangs at the seam of mapped space. ' +
    'It was shut forty years ago, and its own logs say nobody has crewed it for twenty, yet someone still answers the calls that reach it. ' +
    'You signed onto a supply run to find out who. ' +
    'You wake in the Long Sleep Pod with the taste of stored air in your mouth and a message on the console that you did not write: GOOD. YOU CAME BACK. ' +
    'Your ship should be at the end of the Supply Arm.',
  beats: {
    theBerth: 'the berth is empty, and by the dust your ship has been gone for years',
    theRoll: 'the station already counts you aboard, and its inner doors will not open twice for one name, so yours must come off the board on the Muster Deck, past the Stores Cage',
    theReplies: 'the replies are being written aboard, in your own hand, and the Listening Post will want to hear of it',
    theSides: 'Sabel Quist wants the line kept secret, Kit Osei at the Salvage Camp wants it heard by everyone, and each asks for your word',
    theAnswerer: 'the one who answers is Ansel Vey, an earlier you who took another name',
    theLine: 'the far end is listening, and what it hears next is yours to settle',
  },
  decisions: {
    'name:struck': 'your old name is off the board, and the inner doors open to you',
    'side:office': 'you have given your word to Sabel Quist, and the Office’s way up the Antenna Mast is open from the Listening Post',
    'side:habitats': 'you have given your word to the Free Habitats, and their way over the hull is open from the Salvage Camp',
    'ansel:relieved': 'you lead Ansel down from the desk, and the way on to the line opens from the Listening Post',
    'ansel:answering': 'you leave Ansel to go on answering, and the way on to the line opens from the Listening Post',
  },
  endings: {
    silent: {
      opening: 'You sit with the line until it goes quiet. Nothing will send you back now, and something very far away has lost the only voice it knew.',
      parts: aftermath(
        'Sabel Quist writes one last entry, closes the book and asks if you would like some tea.',
        'Kit Osei plays the old calls to the camp one by one, now that there will be no more.',
        'On the Ring people still look up at the hour when the calls used to come.',
        'Ansel Vey sleeps a whole night through and wakes with nothing to answer.',
        'Ansel Vey keeps the headset on a while longer, listening to nothing.',
        'You never learn who had been speaking for you.',
      ),
    },
    open: {
      opening: 'You walk back and leave the line open. Anyone may speak on it now, and the far end will keep whoever it hears.',
      parts: aftermath(
        'Sabel Quist sends report after report, and nobody at the Office writes back.',
        'Kit Osei puts the line on every speaker the Free Habitats own, and people queue to say their names.',
        'By morning there is a queue at every speaker on the Ring.',
        'Ansel Vey teaches the first callers what not to promise.',
        'Ansel Vey keeps the desk and no longer has to keep it alone.',
        'One voice among the many sounds like yours, and you never find out whose it is.',
      ),
    },
    across: {
      opening: 'You answer in person. The far end learns at last what an ending is, and in the Long Sleep Pod someone with your face wakes for the last time.',
      parts: aftermath(
        'Sabel Quist is waiting by the pod with a blanket, and this time she explains everything.',
        'Kit Osei is waiting by the pod with something hot to drink, and this time nobody pretends.',
        'Tuck lays a folded blanket by the pod and waits.',
        'Ansel Vey sits down beside the newcomer and gives them the old name back.',
        'Ansel Vey hears you arrive at the far end, and answers.',
        'The newcomer asks who used to sit at the desk, and nobody can say.',
      ),
    },
  },
}
